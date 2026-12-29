# @priemskiyyy/chime

Typed, provider-independent notification lifecycles for React Native and TypeScript. The core owns how a notification is declared and validated, which native resource has which owner, what the permission and the push registration are, in what order local commands reach the SDK and what is known about their outcome, and which interaction goes to which consumer. Adapters translate one injected notification SDK each: Expo Notifications, Firebase with Notifee, or OneSignal.

No runtime dependencies, ESM only, no side effects on import. The native adapters are experimental. Only the Expo adapter has been run on a phone, with local notifications.

## Installation

```sh
pnpm add @priemskiyyy/chime @priemskiyyy/chime-expo
```

## Use it

```ts
import { Chime, notification } from "@priemskiyyy/chime";
import { expo } from "@priemskiyyy/chime-expo";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { z } from "zod";

export const chime = new Chime({
  adapter: expo({
    sdk: Notifications,
    platform: Platform.OS,
    push: { service: "expo", project: { id: EAS_PROJECT_ID } },
    android: {
      channel: { id: "messages", name: "Messages", importance: "high" },
    },
  }),
  schema: {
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
  },
});

declare module "@priemskiyyy/chime-react" {
  interface Register {
    chime: typeof chime;
  }
}

chime.start().then((startup) => {
  if (startup.status === "failed") {
    console.warn(startup.error.code);
  }
});
```

```ts
export const enableNotifications = async () => {
  await chime.permissions.request();
  await chime.push.register();
  await chime.display({
    id: "conversation-1",
    type: "message",
    data: { conversationId: "1" },
    content: { title: "New message" },
  });
};
```

Creating a `Chime` starts nothing. Call `start()` at boot without a top-level `await`, which Metro does not run, keep its promise and prompt from a user action. `display` resolves a result and does not throw for an expected failure: it fails with `PERMISSION_REQUIRED`, without calling the SDK, when a read made for that call says the permission is `denied`. A command made while `start()` is in flight waits for it. See [the API and lifecycle](https://github.com/priemskiyyy/chime/blob/main/docs/api.md), [the permission check](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#permission-check) and [interactions](https://github.com/priemskiyyy/chime/blob/main/docs/interactions.md) for the options, results, events, the consumer and the queue. Without a device, swap the adapter for the mock, see [the mock](#other-entries).

## Other entries

**`@priemskiyyy/chime/protocol`** encodes and decodes the wire envelope a sender and the app agree on. It has no SDK or framework dependency and runs on a server, see [the wire protocol](https://github.com/priemskiyyy/chime/blob/main/docs/protocol.md).

**`@priemskiyyy/chime/mock`** is `createMockAdapter`, a scriptable fake SDK for your tests. It records what was submitted, delivers received messages, presses and token rotations on command, and lets a test replace the answers to permission, registration and display. `mock.permission.set("denied")` is the person changing Settings, and `mock.permission.answer("denied")` is what they say at the next prompt. It reports no execution context of its own, so a registered, ready consumer runs. It is a test double, not evidence of device behavior.

Pass the `schema` and the mock simulates the provider and the person with typed helpers, encoded with the real wire protocol, so a test never hand-builds a `NativeObservation`:

```ts
import { Chime, notification } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { z } from "zod";

const schema = {
  reminder: z.object({ taskId: z.string() }),
  message: notification({
    schema: z.object({ conversationId: z.string() }),
    actions: { open: { title: "Open", execution: "foreground" } },
  }),
};

const mock = createMockAdapter({ schema });
const chime = new Chime({ adapter: mock.adapter, schema });

await chime.start();
mock.receive({ type: "reminder", data: { taskId: "1" } });
mock.press({ type: "message", data: { conversationId: "7" } });
mock.act({ type: "message", data: { conversationId: "7" }, action: "open" });
```

Without a schema `press` and `act` are absent, and a wrong type, wrong data or wrong `input` fails to compile. `receive` and `fire` return the resolution your `foreground` policy chose, `receive` also takes a raw observation, and `MockAdapter<typeof schema>` annotates a mock. See [application testing](https://github.com/priemskiyyy/chime/blob/main/docs/testing.md) for every member.

**`@priemskiyyy/chime/testing`** is `testNotificationAdapter(name, create)`, the conformance suite every adapter runs: construction is cold, every declared operation has a port, and cleanup stops retained SDK callbacks. It imports `vitest`, which is an optional peer.

To write an adapter, use `createNotificationAdapter` and, to pair a push transport with a local presenter, `combine`. See [writing an adapter](https://github.com/priemskiyyy/chime/blob/main/docs/writing-an-adapter.md), the [repository README](https://github.com/priemskiyyy/chime#readme) and the [verification matrix](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md).

## Tests

**Ran**: unit and property tests against the mock and in-process fakes, type contracts, the packed consumer, and a fuzz against a fake world. On an Android phone and an iPhone: the Expo adapter, with local notifications. **Did not run**: APNs, FCM or a provider's servers. See the [verification matrix](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md).

## License

[MIT](https://github.com/priemskiyyy/chime/blob/main/LICENSE)
