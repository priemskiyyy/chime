---
description: "How Chime hands a notification press or action to your application: a bounded in-memory queue, one consumer, readiness and scope fences, uncertain attempts, retry and discard, and background handlers."
---

# Interactions

An interaction is something the user did to a notification: pressed its body, pressed an action button, replied with text, or dismissed it. Chime turns each one into a typed value, keeps the ones your visible application must handle in a queue, and gives them to exactly one consumer at a time.

The queue lives in memory. Nothing is written to disk, so a process that is killed loses whatever was waiting in it. Everything below describes a single running application.

## What arrives

| `kind`    | Meaning                                                      | Where it goes                                                                                   |
| --------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `press`   | The user pressed the notification itself.                    | The queue, for the foreground consumer.                                                         |
| `action`  | The user pressed an action button, with `input` for a reply. | The queue when its `execution` is `foreground`; the background handler when it is `background`. |
| `dismiss` | The user dismissed it.                                       | Passive observers only, through the `interaction` event.                                        |

The type follows the schema. The notification `type`, the `action` and its `input` narrow together, with no assertion, and `input` is the output of the action's validator, so a reply validated by `z.string().trim()` arrives trimmed:

```ts
const registration = chime.interactions.consume(
  async (interaction, context) => {
    if (interaction.kind === "action" && interaction.action === "reply") {
      await sendReply(interaction.data.conversationId, interaction.input);

      return;
    }

    if (interaction.type === "message" && !context.signal.aborted) {
      await openConversation(interaction.data.conversationId);
    }
  },
  { ready: false, scope: null },
);
```

Every interaction also carries the notification's fields (`data`, `content`, `event`, `ref`, `expires`, `created`, `audience`), its own `interaction.id` and `captured.at`, and `execution`, which is `foreground` for everything the consumer receives. An `interaction.id` is never used again: a retried press keeps its id, and no other press gets it, not even after a restart. Actions are validated before they are queued: a name the schema does not declare, or an input the action's validator refuses, is reported on the `invalid` event and never reaches a consumer.

## Execution

Chime holds interactions back only when it knows the application cannot act on them. A registered, ready consumer receives them unless the `execution` option reads an app in the `background`. An unknown reading dispatches, and without the option nothing is ever known, so a ready consumer always runs. Dispatch starts when `start()` completes; a press that arrives during startup waits in the queue.

`execution` is an optional refinement: an observable of `{ phase, interaction }`, which is what the `state` of a [Pulse](https://github.com/priemskiyyy/pulse) is. With it a press waits while the app is behind another app, and runs when the app is in front again:

```ts
import { Chime } from "@priemskiyyy/chime";
import { Pulse } from "@priemskiyyy/pulse";
import { reactNative } from "@priemskiyyy/pulse/react-native";
import { AppState, Platform } from "react-native";

const pulse = new Pulse({
  adapter: reactNative({ appState: AppState, platform: Platform.OS }),
});

pulse.start();

const chime = new Chime({ adapter, schema, execution: pulse.state });
```

| Field         | Values                                  | What Chime does with it                                                                              |
| ------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `phase`       | `foreground`, `background` or `unknown` | `background` holds the next interaction and ends the attempt that runs. Nothing else holds one back. |
| `interaction` | `available`, `unavailable` or `unknown` | Never holds anything back. When it is no longer `unavailable`, Chime reads the permission again.     |

Chime does not depend on Pulse. Any object with `get()` and `subscribe(listener)` over an `ExecutionContext` works, such as a store of your own in a test. Without TypeScript, the `{ runtime, visibility }` of 0.1 is taken without an error, and a press in the background is then handled at once. Start the Pulse yourself, and before the Chime: until it starts its state is `unknown`, which holds nothing back. Chime follows the state from the moment it acquires its adapter, and stops when it is disposed. It never starts or disposes the Pulse.

`interaction` turns `unavailable` when something covers an app that is still in front: a system dialog or Control Center on iOS, where `AppState` reads `inactive`, and on Android whatever takes the focus of the window, such as the notification shade or a `Modal`. A press can come from exactly there, so none waits for it to pass, and a handler that is running when it happens finishes. A handler that is running when `phase` turns `background` is aborted and parked as `uncertain`, as it is for the other reasons that end an attempt: `ready: false`, a new `scope`, the timeout and disposal. Which events make iOS report `inactive`, and Android a lost focus, was read in the source of React Native 0.86.3 and not run on a device, see [the device checklist](verification.md#the-device-checklist).

Chime stamps the same reading on what it reports, so the `received` event and the `foreground` policy say where a notification arrived. An adapter reports none of it. With `execution`, the permission is also read again when the person returns to the app, see [the permission](api.md#permission). Whether the application can act, with navigation mounted and the session hydrated, is the consumer's `ready`.

## The consumer

`chime.interactions.consume(handler, { ready, scope? })` registers the one consumer and returns a registration with `update({ ready, scope? })` and `dispose()`. A second consumer throws `INTERACTION_CONSUMER_CONFLICT`: two screens each acting on the same press is a race, so Chime makes the application decide who owns it. Registering one after `dispose()` throws `DISPOSED`. In React, [`useNotificationConsumer`](react.md#consume-interactions) registers it for you.

The options are the application's readiness and session, and `registration.update` replaces both at once:

| Field   | Meaning                                                                                                                                                                                                                            |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ready` | Required. `false` holds every interaction in the queue. Set it `true` when navigation is mounted and session hydration has finished.                                                                                               |
| `scope` | A string or `null`, and `null` when omitted. Use a new opaque key for each authenticated session, even when the account id repeats. Leaving a key for another one, or for `null`, ends its session: what waited for it is dropped. |

```ts
const registration = chime.interactions.consume(() => {}, {
  ready: false,
  scope: null,
});

registration.update({ ready: true, scope: session.key });

registration.update({ ready: false, scope: null });
```

Changing `ready` to `false`, changing the scope key or disposing the registration aborts the attempt that is running and parks its interaction as `uncertain`, or drops it with its scope.

An interaction remembers the scope under which it arrived, and leaving a scope that is not `null` drops every interaction of it, so a press that waits for one person never reaches the next:

- It counts in every state: what is `pending`, `failed` or `uncertain`, and what is being handled, whose handler is aborted as above. Each one is reported as the diagnostic `interaction.dropped`, after `interaction.uncertain` for the one that ran.
- An interaction that arrived under `null` stays, because the press that opens an app comes before the person is known. It goes to whoever is ready first, and once the handler of a scope has begun it, it belongs to that scope.
- A scope that comes back gets nothing back: what was dropped at the sign-out is gone, also when the same key signs in again. While a session only loads or is refreshed, keep its key and turn `ready` off, which drops nothing.
- Disposing the registration names nobody. The scope stays until a consumer names another one, so the same key finds what waited meanwhile, and another key or `null` drops it.

The scope is a fence, not authentication: before navigating, authorize the target against current application state, and check `context.signal.aborted` after every `await`. Account changes are worked through in [the recipes](recipes.md#account-changes-and-navigation).

The handler receives the interaction and a `HandlingContext`:

| Field         | Meaning                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `signal`      | Aborts on timeout, scope change, `ready: false`, consumer removal or disposal. An abort cannot undo effects already made. |
| `idempotency` | `{ key }` when the SDK gave a native occurrence id, otherwise `null`. Treat the key as opaque.                            |

It returns nothing or a promise of nothing, so an arrow that returns another API's promise needs a block body, and returning removes the interaction. A handler that throws or rejects parks the interaction as `failed`, and one that runs past `interactions.timeout` (30 seconds by default) parks it as `uncertain`. Interactions are handled one at a time, in the order they were admitted. To drop one without acting on it, return.

Navigation stays yours: hand the route to your router, and return once the result is known. Passive observers, such as analytics, subscribe to `chime.events.on("interaction", ...)` and never navigate: they cannot consume anything.

## Replies on Android

Android keeps a notification that took a text reply in the shade with an endless "sending" spinner until the app updates or removes it. Once your handler has dealt with the reply, dismiss that notification, or display it again with the same `id` to replace it:

```ts
const registration = chime.interactions.consume(
  async (interaction) => {
    if (interaction.type === "message" && interaction.action === "reply") {
      await sendReply(interaction.data.conversationId, interaction.input);

      if (interaction.ref !== null) {
        await chime.displayed.dismiss(interaction.ref);
      }
    }
  },
  { ready: true },
);
```

`ref` is the notification Chime displayed, so it is `null` for a push the OS presented itself, and Chime cannot dismiss that one. What the dismissal does depends on Android. On a Galaxy with Android 15 the notification was gone, see [the run](verification.md#run-on-two-phones-with-a-pulse). On an emulator with Android 16 no spinner was left, but the notification stayed with the text of the reply, see [the run](verification.md#run-on-an-android-emulator). Both ran with Expo; Notifee was not run.

## Folded groups on Android

Android can fold several notifications of one app into a group. On an emulator with Android 16 it did so with two. A press on the folded group is not a press on a notification: Android opened the app as its icon does, removed them all, and no press arrived. Do not count on a press for what the person must see. When the app comes to the front, show from your own data what is new.

## The queue

`chime.interactions.get()` is the list of summaries, safe to render and to log: `id`, `type`, `kind`, `state`, `captured.at`, `attempts` and `reason`, with no data and no reply text. `reason` is `"HANDLER_FAILED"` after the consumer threw, `"OUTCOME_UNKNOWN"` after an attempt was abandoned or ran past its timeout, and `null` otherwise.

| `state`     | Meaning                                                                                  | Next                                          |
| ----------- | ---------------------------------------------------------------------------------------- | --------------------------------------------- |
| `pending`   | Admitted, waiting for a ready consumer.                                                  | `handling` when it is its turn.               |
| `handling`  | A handler is running, or begins in this moment.                                          | Removed, `failed` or `uncertain`.             |
| `failed`    | The handler threw. Nothing is known to have happened beyond what it did before throwing. | `retry` or `discard`.                         |
| `uncertain` | An earlier attempt may have taken effect: timeout, `ready: false`, the app went behind.  | `retry` with `uncertain: true`, or `discard`. |

```ts
const parked = chime.interactions
  .get()
  .filter(({ state }) => state === "uncertain");

for (const { id } of parked) {
  await chime.interactions.retry(id, { uncertain: true });
}
```

- `uncertain` is only for an attempt whose handler began. A subscriber hears `handling` right before the handler runs, and when it ends the attempt there, the interaction is `pending` again with the `attempts` it had, and the next ready consumer gets it.
- `retry(id, { uncertain })` puts a `failed` interaction back to `pending`. An `uncertain` one needs `uncertain: true`, because replaying it can repeat an effect: answering without the flag fails with `OUTCOME_UNKNOWN`. A pending or running one answers `NOT_CURRENT`, and an expired one `EXPIRED`.
- `discard(id)` removes any interaction that is not running and resolves `{ status: "discarded" }`, or a `NOT_CURRENT` failure for an unknown or running one. Chime never replays an uncertain attempt by itself.
- The queue holds 32 interactions. When it is full, the new interaction is refused with `QUEUE_OVERFLOW` on the `error` event, and expired entries are dropped first.
- An interaction lives 24 hours from capture, or until the notification's own `expires`, whichever comes first. An expired entry is never dispatched, and one that arrives already expired is refused with `EXPIRED`. `interactions.get()` can still list an entry past its expiry, until Chime next admits an interaction, a ready consumer's turn reaches it, or you `retry` it. Each of those removals is reported as the diagnostic `interaction.expired`.
- When the consumer leaves a scope that is not `null`, the interactions of that scope are dropped, see [the consumer](#the-consumer).

The queue is observable: `chime.interactions.subscribe(...)`, or `useNotificationInteractions()` in [React](react.md). Observing it consumes nothing.

## Background work

Actions declared with `execution: "background"`, and a message that arrives while the application is not showing its UI, go to the background handler instead of the queue. A press that wakes the application still waits in the queue for the foreground consumer. Register the handler at the application entry point, before React mounts, so a message that wakes the process finds it:

```ts
chime.registerBackgroundHandler(async (event, context) => {
  if (event.kind === "received") {
    if (event.notification.type === "message") {
      await refreshConversation(event.notification.data.conversationId);
    }

    return;
  }

  if (event.interaction.action === "markRead") {
    await markConversationRead(
      event.interaction.data.conversationId,
      context.idempotency?.key ?? event.interaction.event.id,
    );
  }
});
```

Call it without `await` at the entry point: registration returns a promise of `{ status: "registered" }` or a failure, and Metro does not run a top-level `await` in an app bundle.

- Background actions need an adapter that can carry them: Notifee, or Expo on Android with a task manager. For an adapter that cannot, `new Chime` throws `INVALID_CONFIGURATION` with a message that names the adapter, the notification type and the action.
- `event` is `{ kind: "received", notification }` or `{ kind: "action", interaction }`, and only declared background actions appear. Foreground policy never runs for background receipt.
- `context` carries `signal`, `expires`, a best-effort `idempotency` key and `present()`. `context.expires` is the earliest of the native expiry, the envelope's `expires` and, for an action, the action's, and it ends the handler: the handler is bounded by 10 seconds or that moment, whichever comes first, and an expired call cannot start a later display.
- `context.present(content?)` asks the adapter that displays to show a data-only message locally, once, with the same `content` rules as the [foreground policy](api.md#foreground-presentation). It fails with `INVALID_PAYLOAD` when neither a non-empty title nor a non-empty body results, with `PERMISSION_REQUIRED` when the permission reads `denied` (see [the permission check](api.md#permission-check); a background handler need not have started the Chime), and with `UNSUPPORTED_OPERATION` for an action, a message without an envelope, one the provider shows or an adapter that cannot display. Repeated calls return the first call's promise, so only the first call's `content` counts. See [recipes](recipes.md#show-a-data-only-push).
- A failure or timeout is reported as an `error` event. So is a background push or a background action that arrives after any of its expiries, the native one, its envelope's `expires` or an action's: it is refused with `EXPIRED` and the handler does not run. `expires` is compared with the device's clock, see [the envelope](protocol.md#the-envelope). Chime does not retry background work.
- A background action that arrives while no handler is registered is handled by nobody and is not kept for a later one. The `interaction` event tells it as always, and the `error` event says `BACKGROUND_HANDLER_MISSING`. A push that arrives behind without a handler is no error: nothing was asked of anybody.
- The app's own notification, one Chime displayed or scheduled and the SDK reports back while the app is in the background, does not run the handler: the `received` event still fires, as it does in the foreground, and nothing else happens.
- With Expo on Android the same push can reach the task and then the live listener. When the adapter recognizes the two as one message, the handler runs once and `received` fires once, and the `foreground` policy still decides what the system does with the live copy. It recognizes an FCM message by its message id, in either order. A message without an id, and any iOS push, is matched only by its Chime envelope, within about two seconds, and only when the live listener comes first, see [the Expo README](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/expo/README.md).
- What the operating system allows is not Chime's to promise: a terminated application, Android's force-stop and iOS headless limits decide whether the handler runs at all. See the adapter's README for what it registers.

## What this does not guarantee

- **No persistence.** A killed process loses the queue. If a press must survive, record the intent yourself before you navigate, see [the recipe](recipes.md#press-that-must-survive-a-restart).
- **No exactly-once.** Native occurrence ids are evidence of a repeat, and some are heuristic, such as Notifee's notification id. A press that reaches the application twice is usually collapsed to one interaction, and a deliberate second press soon after can be collapsed too. Expo and Notifee give a press such a heuristic id, so when a listener reports the launch press more than two seconds after Chime has read it, it is handled as a second press. That can happen above all when a push had started your JavaScript before the press opened the app. For an irreversible effect, enforce a uniqueness constraint on your backend with `event.id` or `context.idempotency`.
- **The launch press can reappear.** Each Chime that starts reads the press that launched the application, and the SDK can hand over the same one again, after a Chime is recreated in the same process, such as after a logout, and after an Android restore. Create one Chime per process, and make the handler idempotent with `context.idempotency` where it is present, or with `event.id` on your backend. Whether each SDK returns an old press after the app was killed and opened again was not run on a device, see [the device checklist](verification.md#the-device-checklist).
- **No authentication.** The envelope's `audience` and the scope key are hints and fences, not proof of who is signed in. Authorize again before you act.
