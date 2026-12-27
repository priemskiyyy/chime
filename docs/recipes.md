---
description: "Recipes for common Chime setups: account changes and the interaction consumer, binding a device token to an account, showing a data-only push, idempotent background actions and a press that survives a restart."
---

# Recipes

Each recipe is application code that composes the public API. Chime stays independent of routers, accounts and backends: it never navigates, signs anyone in or talks to your server.

## Account changes and navigation

Create one foreground consumer at the navigation boundary and start it with `ready: false`. Set `ready: true` only when navigation is mounted and session hydration has finished, and give each authenticated session a new opaque scope key, even when the account id repeats. In React, [`useNotificationConsumer`](react.md#consume-interactions) takes the same two values as `{ ready, scope }`:

```ts
const consumer = chime.interactions.consume(
  async (interaction, context) => {
    if (interaction.type !== "message") {
      return;
    }

    await refreshConversation(interaction.data.conversationId);

    if (context.signal.aborted) {
      return;
    }

    await openConversation(interaction.data.conversationId);
  },
  { ready: false, scope: null },
);

consumer.update({ ready: true, scope: session.key });
```

When the session ends, set `{ ready: false, scope: null }`; when another one starts, hand it a new key. Changing the scope aborts the old attempt, so a handler that was mid-navigation for the previous account cannot finish for the next, see [the consumer](interactions.md#the-consumer). Before navigating, authorize the target against current application state, and check `context.signal` after awaited work.

A press that still waits in the queue is not of the old scope: it goes to whoever is ready next, also when that is somebody else. When nobody of the next session may see it, drop the queue as the session ends. Stop the consumer first, because `discard` refuses an interaction that is being handled:

```ts
import type { ConsumerRegistration } from "@priemskiyyy/chime";

export const endSession = async (consumer: ConsumerRegistration) => {
  consumer.update({ ready: false, scope: null });

  for (const { id } of chime.interactions.get()) {
    await chime.interactions.discard(id);
  }
};
```

This reaches what the queue shows at that moment. A press can still arrive later that was meant for the last person, so put the person into the envelope as `audience` and compare it before you open the target.

## Bind a device to an account

A push token addresses a device. It says nothing about who is signed in, and it can outlive a sign-out. Bind it to an account on your backend, from the registration snapshot:

```ts
chime.events.on("registrationChanged", async ({ endpoints, freshness }) => {
  if (freshness === "stale") {
    return;
  }

  for (const endpoint of endpoints) {
    await bindDevice(endpoint, session.key);
  }
});

export const enableNotifications = async () => {
  await chime.permissions.request();
  await chime.push.register();
};

export const syncAtLaunch = () => chime.push.refresh();
```

Call `enableNotifications` from the user action that turns notifications on, and `syncAtLaunch` at every launch after that. The launch read is what finds a token that rotated while the app was not running, see [push registration](api.md#push-registration): its first successful read emits `registrationChanged`, and the handler above binds the current token. `refresh()` on Firebase reads the token without registering the device again.

- Bind each endpoint with its complete identity, `{ provider, kind, value }`, because an Expo token, an APNs token and an FCM token are not interchangeable.
- Include an installation id and a server-issued session or binding revision, and make the server condition the update on that revision. A late request from a previous account must not rebind the installation. Aborting the request locally is an optimization; cancellation alone is not a server-side ordering rule.
- On sign-out, revoke the binding through the session owner. Do not delete the provider token because a component unmounted: registration and permission are independent. Keep opt-out and authorization on the backend as separate facts if delivery policy needs them.
- Never log endpoint values.

## Show a data-only push

A message without a `notification` payload is data-only. It carries the typed envelope and no text, and nothing has shown it, so the application decides whether to present it and with what text. This is the Firebase and Notifee case: Firebase delivers, Notifee displays.

The sender builds the message with the envelope under `data.chime` and no `notification` block:

```ts
import { encodeEnvelope } from "@priemskiyyy/chime/protocol";

export const buildMessage = (token: string, conversationId: string) => {
  const encoded = encodeEnvelope(schema, {
    type: "message",
    event: { id: `message-${conversationId}` },
    data: { conversationId },
  });

  if (encoded.status === "invalid") {
    throw encoded.error;
  }

  return { token, data: { chime: encoded.value } };
};
```

Send that object as an FCM message. Whether a backgrounded or closed app is woken for it is the provider's decision: set the Android priority and the iOS background push headers and `content-available` as Firebase and Apple document them. Nothing here ran on a device.

The text comes from the application, in the two places a message can arrive. While the app is in front, the `foreground` policy answers `present` with the content to show. While it is not, the background handler passes the content to `context.present`:

```ts
import { Chime } from "@priemskiyyy/chime";

export const withText = new Chime({
  adapter,
  schema,
  foreground: (notification) => {
    if (notification.type !== "message") {
      return { action: "delegate" };
    }

    return { action: "present", content: { title: "New message" } };
  },
});

withText.registerBackgroundHandler(async (event, context) => {
  if (event.kind !== "received" || event.notification.type !== "message") {
    return;
  }

  const result = await context.present({ title: "New message" });

  if (result.status === "failed") {
    console.warn(result.error.code);
  }
});
```

- The content is `{ title?, body?, subtitle? }`, and the result needs a non-empty `title` or `body`. The rules for merging it, for a message the system shows itself and for refusing it are in [foreground presentation](api.md#foreground-presentation) and [background work](interactions.md#background-work).
- The notification Chime displays carries every action its type declares. It comes back as a `received` event with `origin: "local"` and never goes through the policy again, so it is not presented twice.

To display from a listener instead, call `chime.display` yourself. Use it when the text needs work the synchronous policy cannot do, or when a redelivered message must replace its own notification. Do not combine it with a `present` decision for the same message: the message would be shown twice.

```ts
chime.events.on("received", async ({ notification, origin }) => {
  if (origin !== "remote" || notification.type !== "message") {
    return;
  }

  await chime.display({
    id: notification.event.id,
    type: "message",
    data: notification.data,
    content: { title: "New message" },
    event: notification.event,
  });
});
```

Filter on `origin: "remote"`: without it the handler would display its own notification again. Using the sender's `event.id` as the logical `id` makes a redelivered message replace its own notification instead of adding a second one. `data` takes the schema's input, so a notification whose validator transforms its payload needs the input shape here.

## Idempotent background actions

A background action can arrive more than once, and the process that handles it can be killed halfway. Make the effect idempotent on the backend, not in Chime:

```ts
chime.registerBackgroundHandler(async (event, context) => {
  if (event.kind !== "action" || event.interaction.action !== "markRead") {
    return;
  }

  await markConversationRead(
    event.interaction.data.conversationId,
    context.idempotency?.key ?? event.interaction.event.id,
  );
});
```

Send `event.id` (the sender's business identity) with the request, and enforce it with a uniqueness constraint in your database. `context.idempotency` describes native occurrence evidence for this delivery and may be `null`; it is a hint that a repeat is a repeat, never a substitute for checking whether the domain operation already happened.

## Press that must survive a restart

The queue is in memory. A press that was captured but not handled when the process died is lost, apart from the press that launched the application, which the adapter reads again at the next `start()` where the SDK keeps it, see [what this does not guarantee](interactions.md#what-this-does-not-guarantee). If losing a press is unacceptable, write your own record when it is captured, from the passive `interaction` event, and clear it when the consumer finishes:

```ts
chime.events.on("interaction", async ({ interaction }) => {
  if (interaction.kind === "dismiss") {
    return;
  }

  await savePendingIntent(interaction.event.id, interaction.type);
});
```

`savePendingIntent` is yours, with the storage and the retention you choose. Chime does not persist anything on your behalf.
