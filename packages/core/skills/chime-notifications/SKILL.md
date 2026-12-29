---
name: chime-notifications
description: "Use when an application sends, shows or reacts to notifications through @priemskiyyy/chime: declaring the schema, starting the Chime, asking for the permission, registering for push and binding the token, showing or scheduling a notification, opening a screen from a tap, replies, sign-in and sign-out, background handlers, and testing all of it with the mock. Not for connecting an SDK that has no adapter (write-adapter)."
metadata:
  purpose: "Teach what goes wrong around a notification: a tap that waits until the app can act and never opens something for the wrong person, results that are read and not assumed, one Chime for each process, and evidence that is not taken for more than it is."
  type: core
  library: "@priemskiyyy/chime"
  library_version: "0.2.0"
sources:
  - src/utils/Chime.ts
  - src/types/ChimeOptions.ts
  - src/types/ConsumerOptions.ts
  - src/types/InteractionSummary.ts
  - src/types/ExecutionContext.ts
  - src/mock/createMockAdapter.ts
  - priemskiyyy/chime:docs/api.md
  - priemskiyyy/chime:docs/interactions.md
  - priemskiyyy/chime:docs/recipes.md
  - priemskiyyy/chime:docs/react.md
  - priemskiyyy/chime:docs/testing.md
---

# Notifications with Chime

One `Chime` for each process owns the SDK. A tap waits in its queue until exactly one consumer says that it is ready, and a command answers with a result that you have to read.

## Rules

- One Chime for each process, at module scope (see Setup).
- Ask for the permission only from something the person does (see Ask, register and bind).
- `ready` is false until the app can act, and `scope` names who is signed in (see Handle a tap, Sign out).
- Read the `status` of every result (see Show a notification).

## Setup

```ts
import { Chime, notification } from "@priemskiyyy/chime";
import { expo } from "@priemskiyyy/chime-expo";
import { Pulse } from "@priemskiyyy/pulse";
import { reactNative } from "@priemskiyyy/pulse/react-native";
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";
import { z } from "zod";

export const schema = {
  message: notification({
    schema: z.object({ conversationId: z.string() }),
    actions: {
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string(),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};

const pulse = new Pulse({
  adapter: reactNative({ appState: AppState, platform: Platform.OS }),
});

pulse.start();

export const chime = new Chime({
  adapter: expo({
    sdk: Notifications,
    platform: Platform.OS,
    push: { service: "native" },
    android: {
      channel: { id: "messages", name: "Messages", importance: "high" },
    },
  }),
  schema,
  execution: pulse.state,
});

chime.start().then((startup) => {
  if (startup.status === "failed") {
    console.warn(startup.error.code);
  }
});
```

- Constructing does nothing native. Call `start()` at boot and do not await it at module scope: a command made meanwhile waits for it.
- `execution` takes the `state` of a Pulse from `@priemskiyyy/pulse`, and the Pulse starts before the Chime. Without it a tap can run while the app is behind, and with Firebase on Android a tap that opens an app which a push had started is lost.
- Do not make `ready` depend on `pulse.state.get().interaction`: on Android it is `unavailable` while the notification shade is open, which is where a tap comes from, and turning `ready` off stops the handler that runs.
- A second Chime over the same SDK fails with `OWNERSHIP_CONFLICT`. Do not make a new one at a sign-in: the SDK can hand it the tap that launched the app once more.
- A schema that you hoist needs `notification(...)` around each entry with actions, or its literals widen and `new Chime` refuses it.

## Core Patterns

### Handle a tap

```ts
const consumer = chime.interactions.consume(
  async (interaction, { signal }) => {
    if (interaction.type !== "message") {
      return;
    }

    const { conversationId } = interaction.data;

    if (interaction.action === "reply") {
      await sendReply(conversationId, interaction.input);

      return;
    }

    await refreshConversation(conversationId);

    if (signal.aborted) {
      return;
    }

    await openConversation(conversationId);
  },
  { ready: false, scope: null },
);

export const handleSession = () => {
  consumer.update({ ready: true, scope: session.key });
};
```

- Set `ready` true once navigation is mounted and the session is known. Until then every tap waits.
- Look at `signal.aborted` after every `await`, and return only when the work is done.
- `action` is `null` for a tap on the notification itself, and the name of a button otherwise.
- There is one consumer. A second one throws `INTERACTION_CONSUMER_CONFLICT`.
- A handler that throws parks the tap as `failed`. One that is stopped by its time, by `ready: false` or by the app going behind parks it as `uncertain`. Chime never repeats either. `interactions.retry(id)` does, and an uncertain one needs `{ uncertain: true }`, because it may have had its effect.
- `chime.events.on("interaction", ...)` is for analytics. It does not take the tap out of the queue.
- In React use `useNotificationConsumer(handler, { ready, scope })` from `@priemskiyyy/chime-react`, once, near the navigation and outside of a `<Suspense>` boundary that the handler can suspend.

### Sign out

Chime does not know people, only the `scope` you name. Leaving one stops its handler and drops every tap that came under it, also one that failed:

```ts
import type { ConsumerRegistration } from "@priemskiyyy/chime";

export const signOut = (consumer: ConsumerRegistration) => {
  consumer.update({ ready: false, scope: null });
};
```

- Do not empty the queue by hand. A tap that came under `null` stays on purpose: the one that opens the app comes before you know who is there.
- `null` is a sign-out. While the session of the same person only loads or is refreshed, keep the key and set `ready: false`.
- In React the key goes into `useNotificationConsumer`. Unmounting it names nobody, so the next `scope` decides.

A push for the last person can still arrive later, or lie in the tray, and be tapped by the next one. Let the sender put the person into the envelope, and compare before you open:

```ts
chime.interactions.consume(
  async (interaction) => {
    const user = interaction.audience?.user;

    if (user !== undefined && user.id !== session.user.id) {
      return;
    }

    if (interaction.type === "message") {
      await openConversation(interaction.data.conversationId);
    }
  },
  { ready: true, scope: session.key },
);
```

`audience` is a hint and not a proof, so the server still decides what the person may read.

### Ask, register and bind

```ts
export const enableNotifications = async () => {
  const permission = await chime.permissions.request();

  if (permission.authorization === "denied") {
    return;
  }

  await chime.push.register();
};

chime.events.on("registrationChanged", async ({ endpoints, freshness }) => {
  if (freshness === "stale") {
    return;
  }

  for (const endpoint of endpoints) {
    await bindDevice(endpoint, session.key);
  }
});
```

- `unknown` and `not-determined` are not a denial. Only `denied` is.
- At every later launch call `push.refresh()` when the person has turned notifications on. A token that changed while the app was closed raises no event, and the first read tells it.
- Chime does not send the token to your server again when that fails. Keep what is not bound yet, and try again yourself, with a pause.

### Show a notification

```ts
export const showMessage = async (conversationId: string, text: string) => {
  const result = await chime.display({
    id: `conversation-${conversationId}`,
    type: "message",
    data: { conversationId },
    content: { title: "New message", body: text },
  });

  if (result.status === "failed") {
    console.warn(result.error.code);
  }
};
```

- The same `id` replaces the notification that is there.
- `PERMISSION_REQUIRED` means that the SDK was not called. Chime reads the permission for each command, so do not check the snapshot first.
- `submitted` says that the SDK took it, and not that anybody saw it.
- `unknown` means that your deadline or signal ended the wait, and the notification can be there already. Do not send it again by yourself: look at `chime.displayed.list()`.

### Test it

```ts
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expect, test } from "vitest";

test("a tap waits until the app is ready", async () => {
  const mock = createMockAdapter({ schema });
  const app = new Chime({ adapter: mock.adapter, schema });
  const opened: string[] = [];

  const consumer = app.interactions.consume(
    (interaction) => {
      if (interaction.type === "message") {
        opened.push(interaction.data.conversationId);
      }
    },
    { ready: false },
  );

  await app.start();
  mock.press({ type: "message", data: { conversationId: "1" } });

  expect(opened).toEqual([]);

  consumer.update({ ready: true });

  expect(opened).toEqual(["1"]);
  app.dispose();
});
```

`mock.permission.set("denied")` is the person in the settings, `mock.act` a button, `mock.receive` a push while the app is open, and `mock.controls.initial` the tap that launched the app. A mock is no device.

## Common Mistakes

### A tap handled in the event listener

Wrong: `chime.events.on("interaction", ({ interaction }) => navigate(...))`. It runs before navigation is mounted, for whoever is signed in, and the tap stays in the queue as well. Take it with `interactions.consume`.

### A listener that asks again at every failure

Wrong: a `chime.badge.subscribe` or `chime.status.subscribe` listener that calls `refresh()` or `start()` when it reads an error. It hears its own failure and never stops. Ask again from a timer or from something the person does.
