---
description: "The Chime API in one place: construction and options, the lifecycle, permission, push registration, local commands, foreground presentation, results and errors, events and diagnostics."
---

# API and lifecycle

One `Chime` serves one application, over one adapter and one schema. This page is the reference; [getting started](getting-started.md) builds one step by step.

| Member                                                   | What it does                                                                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `start()`                                                | Acquires the adapter's native resources and starts a permission read. Never prompts, never registers. |
| `registerBackgroundHandler(handler)`                     | Acquires the adapter and installs its background callbacks. Call it at the application entry point.   |
| `dispose()`                                              | Ends the lifetime for good. Synchronous and idempotent.                                               |
| `status`, `permissions`, `push`, `interactions`, `badge` | Observable state, each with `get()` and `subscribe()`, plus the methods below.                        |
| `diagnostics`                                            | A bounded history of redacted codes. It carries no notification content.                              |
| `events.on(name, handler)`                               | Observes `received`, `interaction`, `registrationChanged`, `invalid`, `unrecognized` and `error`.     |
| `display(request)`, `schedule(request)`                  | Submits a local notification through the adapter.                                                     |
| `displayed`, `scheduled`                                 | `list()` what Chime owns, and `dismiss(ref)` or `cancel(ref)` one.                                    |
| `operations`                                             | The operations the adapter implements on this platform.                                               |
| `native`                                                 | The SDK handle you passed in, while Chime holds the adapter.                                          |

## Create a Chime

```ts
import { Chime } from "@priemskiyyy/chime";
import { Pulse } from "@priemskiyyy/pulse";
import { reactNative } from "@priemskiyyy/pulse/react-native";
import { AppState, Platform } from "react-native";

const pulse = new Pulse({
  adapter: reactNative({ appState: AppState, platform: Platform.OS }),
});

pulse.start();

export const app = new Chime({
  adapter,
  schema,
  namespace: "app",
  execution: pulse.state,
  foreground: () => ({ action: "present" }),
  interactions: { timeout: 30_000 },
  diagnostics: { history: 50 },
});
```

| Option                 | Default     | Meaning                                                                                                                                                                                                                                                                                    |
| ---------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `adapter`              | required    | One adapter: `expo(...)`, `firebase(...)`, `notifee(...)`, `oneSignal(...)`, or two of them joined by [`combine`](adapters.md#firebase-with-notifee).                                                                                                                                      |
| `schema`               | required    | A plain object of notification names. Each value is a Standard Schema validator, or `notification({ schema, actions })`. See [the schema](#the-schema).                                                                                                                                    |
| `namespace`            | `"default"` | 1 to 256 characters. It scopes the native references Chime mints, so two runtimes in one app can tell their notifications apart. It is encoded into every native notification id and iOS category, so renaming it later orphans what is already scheduled or showing under the old name.   |
| `now`                  | `Date.now`  | The clock, in epoch milliseconds, handed to the adapter too. Expiries, deadlines, `checked.at` and diagnostic timestamps read it, and it reads `Date.now()` at each call, so fake timers move it. A wait (a command's timeout, the start's 10 seconds) is a real timer and never reads it. |
| `execution`            | none        | Optional. An observable of `{ phase, interaction }` that tells Chime when the app is in front, usually the `state` of a [Pulse](https://github.com/priemskiyyy/pulse). See [interactions](interactions.md#execution) for what it holds back.                                               |
| `foreground`           | delegate    | A synchronous policy for a notification that arrives in the foreground. See [foreground presentation](#foreground-presentation).                                                                                                                                                           |
| `interactions.timeout` | 30,000      | How long one consumer attempt may run, in milliseconds, from 1 to 2,147,483,647. The queue itself is fixed: 32 interactions, each valid for 24 hours.                                                                                                                                      |
| `onNativeError`        | none        | Optional, for development: receives the SDK's raw error, see [seeing the raw SDK error](#seeing-the-raw-sdk-error).                                                                                                                                                                        |
| `diagnostics.history`  | 0           | How many diagnostic entries are kept, from 0 to 10,000. Zero keeps the counter and no entries.                                                                                                                                                                                             |

`Chime<TSchema, TAdapter>` has two type parameters, and both are inferred. The adapter fixes the push endpoint type and the type of the SDK's own events, so `chime.push.get().endpoints` and the `native` of a `received` event are typed per adapter.

A configuration Chime cannot work with throws a `ChimeError` with the code `INVALID_CONFIGURATION` from the constructor, and its message says what is allowed: a `namespace` that is not 1 to 256 characters, a duration or count outside its range, a notification name that is not 1 to 256 characters, an action without an id or a title. So does a schema the adapter cannot carry, for example any action on Firebase alone or a text action on OneSignal: the message names the adapter, the notification type, the action and what to change, either the action or the adapter. The constructor does nothing else: it reads no SDK.

### The schema

```ts
import { notification } from "@priemskiyyy/chime";
import { z } from "zod";

export const messages = {
  reminder: z.object({ taskId: z.string() }),
  message: notification({
    schema: z.object({ conversationId: z.string() }),
    actions: {
      open: { title: "Open", execution: "foreground" },
      markRead: { title: "Mark as read", execution: "background" },
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string().trim().min(1),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};
```

A value is either a validator (a notification without actions) or `notification({ schema, actions })`. The keys of `actions` are literal names, and `execution` says whether the action runs in the visible application or in the background. An action with `input` also needs `text`, which is the reply field the OS shows.

`markRead` is a background action, which not every adapter can run: Expo on iOS or without a task manager, Firebase alone and OneSignal refuse a schema that declares one when the Chime is built. Declare it `foreground`, or choose an adapter that runs it, see [what each one implements](adapters.md#what-each-one-implements).

Actions are all or none: every notification of a type shows every action the type declares, so declare a second type when you need a different set. On iOS Chime registers the buttons under the category `${namespace}.${type}`, which it derives itself.

Validators are [Standard Schema](https://standardschema.dev) v1, so Zod, Valibot and ArkType work, and no validator is a dependency of Chime. Validation is synchronous: a validator that returns a promise is refused with `ASYNC_VALIDATION_UNSUPPORTED`. The wire carries JSON, so a validator's input is JSON and its output may be anything it transforms to, such as a `Date`. The types keep the two apart: `display` takes the input, and `received` and the consumer give the output.

## Lifecycle

| State      | Meaning                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------ |
| `idle`     | Constructed. Nothing native has happened.                                                  |
| `starting` | `start()` is waiting for the adapter to be ready.                                          |
| `active`   | The adapter is acquired. A permission read has started; nothing was requested.             |
| `failed`   | `start()` failed. `status.get().error` is the `ChimeError`. A later `start()` tries again. |
| `disposed` | `dispose()` ran. Terminal.                                                                 |

`chime.status.get()` is `{ state, error }`, and `error` is `null` unless `state` is `failed`.

```ts
chime.start().then((startup) => {
  if (startup.status === "failed") {
    console.warn(startup.error.code);
  }
});
```

- `start()` returns a `StartupReport`, `{ status: "active" }` or `{ status: "failed", error }`. Concurrent calls share one result. The adapter has 10 seconds to become ready, then the start fails with `TIMEOUT`. A failed start releases what it took and can be retried; a start after `dispose()` answers `DISPOSED`. `OWNERSHIP_CONFLICT` means another Chime already holds the same SDK object: one native resource has one owner until that Chime is disposed.
- Do not `await` `start()` at module scope, but keep its promise and log a `failed` report, as above. A command made while `start()` is in flight (`display`, `schedule`, the lists, `badge`, `permissions` and `push`) waits for it inside its own `timeout` and then runs, so an unawaited start is safe for commands. When the start fails, the commands that waited fail with the start's own error code, such as `OWNERSHIP_CONFLICT` or `TIMEOUT`, without touching the SDK: `display` resolves `failed` with it, and `permissions.request()` and `push.register()` resolve a snapshot whose `status` is `error` and whose `error` carries it. A command made when `start()` was never called, or after a failed start has finished and before the next one, answers `RUNTIME_NOT_STARTED`, and one made after `dispose()` answers `DISPOSED`. A notification Chime presents from a background handler does not wait for `start()`.
- Active infrastructure is not a permission and not a push token. `start()` starts a permission read without waiting for it, so the snapshot fills in right after, and it never prompts, registers or reads a token. The press that launched the application, when the adapter can read it, is captured during `start()`. A push can start your JavaScript before anybody opens the app. With the `execution` option, a Chime that did not know the app in front when it started, and found no launch press, reads it once more when the app is first in front.
- `registerBackgroundHandler(handler)` acquires the adapter by itself, so it works before and without `start()`. The two share one acquisition: when the adapter cannot open, for example on an `OWNERSHIP_CONFLICT`, a `start()` and a background registration fail together, in either order. Registering the same handler again joins the first call; a different handler throws `BACKGROUND_HANDLER_CONFLICT`. An adapter without background support answers `UNSUPPORTED_OPERATION`. It resolves `{ status: "registered" }` or a failure. See [background work](interactions.md#background-work).
- `dispose()` removes the listeners and claims Chime added, stops notifying observers, drops the interaction queue and makes every later call answer `DISPOSED`. It is not a rollback: it never unregisters the device, deletes a token, cancels a schedule, dismisses a notification or restores a handler you replaced. Whatever the SDK keeps, it keeps.
- `chime.native` is `{ status: "unavailable" }` until the Chime has acquired the adapter, through `start()` or `registerBackgroundHandler()`, and again after a failed start or `dispose()`. In between it is `{ status: "available", adapter }`. `adapter` is the SDK you passed in, with its own type; for `combine` it is `{ transport, presenter }`. Calls through it bypass Chime's ordering and capability checks, so do not replace handlers or mutate resources Chime owns.
- `chime.operations` lists what the adapter implements here, for example `display` or `badge.set`. An operation that is not listed answers `UNSUPPORTED_OPERATION`, never a success.

## Observing state

`status`, `permissions`, `push`, `interactions` and `badge` expose `get()` and `subscribe(listener)`. A listener takes no argument and is not called at once; it reads the new value with `get()`. `subscribe` returns its own unsubscribe function. A snapshot is frozen and stays the same object until it changes.

```ts
const stop = chime.permissions.subscribe(() => {
  console.log(chime.permissions.get().authorization);
});

stop();
```

Subscribing and reading start nothing, so React hooks over them are passive. An exception or a rejected promise from a listener is contained and shows up as the diagnostic `observer.failed`. A `badge` or `status` listener that calls `refresh()` or `start()` each time it reads a failure hears the next failure as well and never stops, so ask again from a timer or from something the person does.

## Permission

`permissions.get()` is the last state of the operating system that Chime read, not a consent flag of your own and not the live answer:

| Field                            | Values                                                                                                                                                                      |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `authorization`                  | `not-determined`, `denied`, `authorized`, `provisional`, `ephemeral` or `unknown`                                                                                           |
| `canAsk`                         | `yes` when `request()` can still show the system prompt, `no` when it cannot, `unknown` when the SDK does not say, see [what `canAsk` reads](adapters.md#what-canask-reads) |
| `settings`                       | `alert`, `sound` and `badge`, each `enabled`, `disabled`, `unknown` or `unsupported`                                                                                        |
| `status`                         | `uninitialized`, `ready`, `unsupported` (the adapter cannot read it) or `error`                                                                                             |
| `checked`, `refreshing`, `error` | When a read last changed or stamped the snapshot, whether a read is running, and the `ChimeError` of a failed read                                                          |

```ts
await chime.permissions.refresh();
await chime.permissions.request({ provisional: true });
await chime.permissions.openSettings();
```

- `refresh()` reads the system state. `request(options)` is the only call that prompts. Its options default to `alert`, `sound` and `badge` on and `provisional` off, and an adapter that cannot honor an option fails with `UNSUPPORTED_OPERATION` instead of ignoring it. Equal concurrent requests join; a request with other options while one is open resolves a snapshot whose `error` is `PERMISSION_REQUEST_CONFLICT`.
- Both resolve the snapshot and never reject. A read that fails keeps the last known `authorization`, sets `status` to `error` and carries the error: a failed refresh never becomes a denial.
- `authorization: "unknown"` means either that nothing was read yet or that the SDK did not say, and `status` tells them apart: `uninitialized` is not read yet, `ready` is an SDK that gave no answer, `unsupported` is an adapter that cannot read permission and `error` is a read that failed. `canAsk` is a word because `unknown` is a real value, not a falsy one: test `canAsk === "yes"`, never `if (canAsk)`. The snapshot is a union on `status`: `status === "error"` gives a non-null `error`, `status === "ready"` gives `checked.at`, and `push.get()` and `badge.get()` narrow the same way.
- The prompt has no deadline of its own beyond the longest timer, about 24.8 days, so `request()` waits for as long as the person takes, and an answer that arrives late is committed. `refresh()` never waits for it: while a prompt is open, `refresh()` resolves the current snapshot at once and starts no read, so an `await chime.permissions.refresh()` in an app-resume handler cannot hang behind the dialog, and the prompt commits its own answer when the person gives it. A `refresh()` that finds a read already in flight joins it. A plain read gives up after 10 seconds with a `TIMEOUT` error on the snapshot, and still commits what the SDK answers later unless a newer read has started.
- `request()` after a denial resolves a snapshot and does not promise a prompt. iOS shows its prompt once, so there the call changes nothing and `canAsk` reads `no`; only Settings can change the answer. On Android with Expo, `canAsk` follows `canAskAgain`, and below Android 13, or in an app that targets below 13, there is no dialog at all, so `request()` only reads. These are the platforms' rules as the SDKs' declarations and source state them, not run on a physical device; the emulator and simulator runs are in [the verification matrix](verification.md#native-evidence).
- There is no permission event, and a change the person makes in Settings raises none either. The snapshot learns of it when Chime reads again: at the next `display`, `schedule` or presentation, at `refresh()`, and, when you gave the Chime an `execution` option, when the person returns to the app. That is a return from the background, or from something that covered the app, such as a system dialog on iOS in which another library asked for the permission. That read is always a new one: it does not join a read that was asked before the return, whose late answer changes nothing once the new one has succeeded, and whoever waits for the older one gets the answer of the new one. While a prompt is open the return reads nothing. Without `execution`, call `permissions.refresh()` yourself when the app resumes and after `openSettings()`. Subscribe to `chime.permissions`, or read it with `useNotificationPermission()` in [React](react.md).
- `openSettings()` resolves `{ status: "submitted" }`, which says the SDK accepted the call and not that the page opened, or a failure. Where the SDK has no such call it fails with `UNSUPPORTED_OPERATION`, see [what each one implements](adapters.md#what-each-one-implements); React Native's `Linking.openSettings()` works with any adapter.

## Push registration

`push.get()` is the device's address and its freshness, independent of permission:

| Field                                      | Values                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `endpoints`                                | Typed `{ provider, kind, value }` addresses, for example `fcm-token` or `expo-token` |
| `freshness`                                | `unknown`, `current` or `stale`                                                      |
| `subscription`                             | `opted-in`, `opted-out`, `unknown` or `not-applicable`                               |
| `status`, `checked`, `refreshing`, `error` | As for permission                                                                    |

```ts
const push = await chime.push.register();

for (const endpoint of push.endpoints) {
  await bindDevice(endpoint, session.key);
}
```

- `register()` acquires an address and `refresh()` reads it again; concurrent equal calls join. The two are separate requests, and when both succeed the newer one wins: once a `refresh()` has started, an older `register()` that succeeds is held back, and dropped when the newer one succeeds too, even if it settled first, and the other way round. A newer call that fails never discards an older success: the held-back result commits when the newer call fails. Each resolves the current snapshot. A rotation the SDK reports replaces the endpoints, and a rotation that arrives during a read wins over that read.
- A token that rotated while your JavaScript runtime was not running raises no event, because nothing was listening. Call `push.refresh()` at every launch of an app that has registered before: its first successful read emits `registrationChanged`, so your binding code sees the current token. `register()` stays behind the user action that turns notifications on.
- `registrationChanged` fires for the first successful read and afterwards only when the set of endpoints, `freshness` or `subscription` differs from the last committed snapshot. A read that fails keeps the known endpoints, marks them `stale` and carries the error, and commits nothing: the next successful read is compared with the last success, so it raises no event when it finds the same state again.
- An endpoint can exist while permission is denied, and an opted-out OneSignal subscription keeps its endpoints, so neither says an alert can be shown. A token is an address, never a user: bind it to your account on your backend, see [recipes](recipes.md#bind-a-device-to-an-account).

## Local commands

`display` submits a notification now, and `schedule` submits it for a later time. Both take the schema's input, wait for a `start()` in flight, need the Chime to be `active` and pass the [permission check](#permission-check).

```ts
const result = await chime.display({
  id: "conversation-1",
  type: "message",
  data: { conversationId: "1" },
  content: { title: "New message", body: "Ada: lunch?" },
});

await chime.schedule({
  id: "task-9",
  type: "reminder",
  data: { taskId: "9" },
  content: { title: "Water the plants" },
  trigger: { at: Date.now() + 3_600_000 },
});
```

| Field                          | Meaning                                                                                                                                                                                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                           | The logical identity, 1 to 256 characters, or the call fails with `INVALID_PAYLOAD` and the operation `display.id` or `schedule.id`. Native references encode namespace, owner and `id`; commands for one `id` run one at a time.                                                               |
| `type`, `data`                 | A schema name and its input. A wrong payload for the name does not compile and is refused at runtime too (`INVALID_PAYLOAD`).                                                                                                                                                                   |
| `content`                      | `title`, `body` and `subtitle`, with no field for sound, image or priority. A non-empty `title` or `body` is required at runtime as well as in the types, or the call fails with `INVALID_PAYLOAD` and the operation `display.content` or `schedule.content`. Display text stays out of `data`. |
| `event`, `expires`, `audience` | The envelope's event id (generated when omitted), its expiry and its intended account or user.                                                                                                                                                                                                  |
| `android`, `ios`               | Placement, each value an `{ id }`: `android.channel`, `android.group` and `ios.thread`. Whether a channel must exist is the adapter's rule.                                                                                                                                                     |
| `trigger`                      | Schedule only: `{ at: number }`, in epoch milliseconds. A value that is not a finite number, or a time that is not after the clock, answers `INVALID_TRIGGER` as a result, never a throw. The platform decides when it actually delivers, and it may batch or defer.                            |

A request carries no `actions`: the notification shows every action its type declares.

`schedule` checks that `trigger.at` is in the future when it is called, and again inside the command's turn, just before the SDK is called, so a slow permission read cannot hand the SDK a time that has passed in the meantime.

iOS keeps only the 64 soonest planned notifications of an app and drops the others without an error. `schedule` still answers `submitted`, which says that the SDK accepted the call, and a sooner notification can push out a later one that was held before (observed with Expo on [an iPhone](verification.md#run-on-two-phones-with-a-pulse)). To notice it, count what `scheduled.list()` gives. To avoid it, plan only the next 64 and add more when the app is opened again. What the app plans without Chime counts too, and the list leaves it out.

Displaying an `id` again asks the SDK to show the same notification again, and the later one replaces the earlier one in the notification list: Chime derives the native identifier from the `id`. What is verified: Notifee's declarations say that notifications with the same ID update the one that exists, Expo's Android source posts under the identifier as its tag with a fixed id, and Expo's iOS source passes the identifier to `UNNotificationRequest`. That the platforms then replace rather than add is theirs to keep, and was not run on a device. Use a new `id` for a second notification.

- `displayed.list()` and `scheduled.list()` resolve `{ status: "ready", value: { refs, completeness } }` or a failure. They list only references this runtime owns, never other applications' notifications, and read the OS on every call. The event stream does not report a notification delivered while the app was not running (observed on an Android emulator, see [the run](verification.md#run-on-an-android-emulator)), so read both lists when the app returns to the front, and again just before an action that depends on them, such as dismissing everything.
- `displayed.dismiss(ref)` and `scheduled.cancel(ref)` take a `NotificationRef` or its logical id string, work on separate domains and refuse a reference of another namespace or adapter with `OWNERSHIP_MISMATCH`. The reference is copied before the call is queued, so mutating it afterwards cannot redirect the removal.
- `badge.get()` is the last count Chime read or wrote, not the badge on the home screen: a push, the operating system or another library changes the real badge without telling Chime, so call `badge.refresh()` whenever the app comes to the foreground. `badge.refresh()` resolves `{ status: "ready", value }` or a failure, and of several reads in flight only the newest one started commits. `badge.set(count)` writes a whole number from 0 up and resolves the same, or `{ status: "unknown", error }` when the write times out or is cancelled after it reached the SDK.
- An unknown write marks the snapshot stale: `status` reads `error` with `OUTCOME_UNKNOWN`, and `value` keeps the last count. A further `badge.set` then resolves `{ status: "failed" }` with `OUTCOME_UNKNOWN` and outcome `not-started`, without reaching the SDK, until the doubt is settled. A later successful `badge.refresh()` that started after the write timed out settles it, because the count it reads says whether the write was applied, and so does the SDK call settling late: an accepted late answer commits the written count, and a late refusal clears the doubt without committing.

A `NotificationRef`, as returned in `ref` and by the lists, and a `BadgeSnapshot`:

| `NotificationRef` | Meaning                                                 |
| ----------------- | ------------------------------------------------------- |
| `namespace`       | The Chime's `namespace`.                                |
| `owner`           | The adapter's id, such as `expo` or `firebase+notifee`. |
| `id`              | The logical `id` you passed.                            |
| `native.id`       | The SDK's own identifier, a string or a number.         |

| `BadgeSnapshot` | Meaning                                                     |
| --------------- | ----------------------------------------------------------- |
| `status`        | `uninitialized`, `ready`, `error` or `unsupported`          |
| `value`         | The count, or `null` when none is known                     |
| `checked`       | `{ at }` of the last read or write, or `null`               |
| `refreshing`    | Whether a read is running                                   |
| `error`         | The `ChimeError` when `status` is `error`, otherwise `null` |

`display`, `schedule`, `dismiss`, `cancel` and `badge.set` take `{ signal, timeout }`. The timeout is a number of milliseconds from 0 up. It defaults to 10 seconds and includes time spent queued, time spent waiting for a start in flight and, for `display` and `schedule`, time spent waiting for the permission read. The wait is a real timer. The deadline is computed from the `now` option when the call is made and read again when the command's turn comes, so an injected clock decides whether a queued command ran out of time. Anything above 2,147,483,647, the longest timer, `Infinity` included, waits that long. A timeout that is not a number from 0 up (`NaN`, a negative number, a string) is misuse: the returned promise rejects with `INVALID_CONFIGURATION`, operation `display.timeout`, `badge.set.timeout` or the like, before anything is queued. An aborted command that never entered the SDK never will; an abort after submission does not undo the native work.

### Permission check

`display`, `schedule` and a notification Chime presents itself (the `foreground` policy's `present` and `context.present()` in a background handler) read the permission from the SDK before they call it, inside the command's turn, so ordering, `timeout` and `signal` still hold. When the read says `denied`, the call resolves `{ status: "failed" }` with `PERMISSION_REQUIRED` and outcome `not-started`, and the SDK is never called. The message is the same for every adapter: it says notifications are off for the app and points at `permissions.request()` while `canAsk` is `yes`, and at the system settings otherwise. The foreground policy's `present` records `presentation.failed` instead of returning a result.

Only a known denial blocks:

- The read is fresh every time. The gate never trusts the snapshot: a person who turned notifications off, or back on, in Settings is seen by the next command, whatever `permissions.get()` held. An `authorized` snapshot costs a read too, so N commands one after another cost N native reads. Commands issued together share one read, including one that was already in flight when they were made, so an answer can predate a change the person made in that instant.
- The read publishes only a change. When the authorization, `canAsk` and the settings are as the snapshot holds them, nothing is published and `checked` does not move, so hooks do not render again per command. A change is published with a new `checked`, and `permissions.refresh()` is the explicit read that always stamps it.
- The wait is bounded at 3 seconds. A read that fails, or is still silent after 3 seconds, counts as not denied, and the command is submitted, because Chime never turns a failed read into a denial. The snapshot still records the failure when the read gives up. A command `timeout` shorter than the read ends the call with `TIMEOUT` and outcome `not-started`, because the SDK was never called.
- `not-determined`, `provisional`, `ephemeral`, `unknown` and an adapter that cannot read permission are submitted as before. That includes a `display` or `schedule` before the first `request()` on iOS, where Expo and Notifee read `not-determined`: on an iOS simulator a `display` before the first prompt was accepted, listed as shown and handed to the app as `received`, with no banner. On Android 13 and later both read `denied` until the person answers, so it does not apply there.
- Only `authorization` decides. An `authorized` permission whose `settings.alert` is `disabled` is submitted too: the person turned banners off, and the OS may still list the notification in the Notification Center. `provisional` and `ephemeral` are allowed.
- An open permission prompt counts as undecided: the command is submitted at once and does not wait for the person. Do not issue `display` or `schedule` while a prompt is open: `await chime.permissions.request()` first.
- `displayed.dismiss`, `scheduled.cancel` and `badge.set` are not checked.

`submitted` still does not mean visible. Chime does not look at Android channel importance, Focus modes or other system rules: a channel needs `importance: "high"` for a banner, see [the channel](getting-started.md#create-the-chime), and a `provisional` grant delivers quietly. It creates the channel and the iOS categories once, at `start()`, and never reads them again: a channel the person later blocks or deletes still returns `submitted`, and so does iOS with Alerts off and Sounds on.

On Android 13 and later Notifee and Expo both read `denied` until the person answers the first prompt, because neither reports `not-determined` there: Notifee reports only `denied` or `authorized`, and Expo maps notifications that are off to `denied`. Notifee reads `canAsk` `unknown` and Expo reads `yes` while the system can still show its dialog. The check then blocks `display` and `schedule` with `PERMISSION_REQUIRED`, which is right, because the OS would drop the notification. The way out is to call `permissions.request()` first, for example behind the action that turns notifications on, so the app's rule is `authorization === "denied" && canAsk !== "no"`: ask, and show a settings screen only when `canAsk` is `no`. An app that schedules at onboarding on Android 13 and later has to request permission before it schedules, or its first schedules fail. This was observed with Expo on an Android emulator ([the run](verification.md#run-on-an-android-emulator)); Notifee and a physical device were not run.

```ts
import { Linking } from "react-native";

const result = await chime.display({
  id: "task-1",
  type: "reminder",
  data: { taskId: "1" },
  content: { title: "Water the plants" },
});

if (result.status === "failed" && result.error.code === "PERMISSION_REQUIRED") {
  if (chime.permissions.get().canAsk === "no") {
    await Linking.openSettings();
  } else {
    await chime.permissions.request();
  }
}
```

`canAsk` is `unknown` when the SDK does not say, and then `request()` is the call to make: it prompts if the OS still can, and otherwise resolves the snapshot as it is. The example uses `Linking.openSettings()` because most adapters have no `permissions.openSettings()`.

## Results and errors

A command resolves a `SubmissionResult`. It does not throw for an expected failure.

| `status`    | Meaning                                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| `submitted` | The SDK accepted the call. `ref` is the owned reference. It does not say anything is visible, delivered or still scheduled. |
| `failed`    | Nothing was done, or the SDK failed the call by refusing it, throwing or rejecting. `error` says which.                     |
| `unknown`   | The call timed out, was cancelled or outlived the Chime after it reached the SDK. `ref` is the reference the call used.     |

A throw or a rejection from the SDK is a `failed` result with `NATIVE_REJECTION`, unless it is already a `ChimeError`, which keeps its code. Its `error.outcome` stays `unknown`, because Chime cannot tell whether the SDK acted before it failed, but the call is over: it does not lock the id, and the next command for it runs. The SDK's own words are not in the result, see [seeing the raw SDK error](#seeing-the-raw-sdk-error). Every error for a call that reached the SDK says `outcome: "unknown"`, whether it came from a command, a permission or push read or a badge call, and only an error raised before the SDK was called says `not-started`.

After an `unknown` result for a logical id, commands for that id resolve `failed` with `OUTCOME_UNKNOWN`, without reaching the SDK, until the SDK call that Chime is still waiting on settles late. An accepted answer, a refusal and a throw all clear it; a timeout alone never does. Chime never retries a native call blindly, and never calls a cancellation a rollback. Only Chime produces `unknown`, from a deadline or an abort that ends the wait while the SDK call is still pending. An adapter's port answers `accepted` or `rejected` and nothing else, see [writing an adapter](writing-an-adapter.md#the-connection-and-the-ports).

```ts
const result = await chime.display({
  id: "task-1",
  type: "reminder",
  data: { taskId: "1" },
  content: { title: "Water the plants" },
});

if (result.status === "failed") {
  console.warn(result.error.code);
}

if (result.status === "unknown") {
  console.warn("The SDK may have shown it.", result.error.code);
}
```

Calls that start or register answer `{ status: "failed", error }` as `Failure`, and observables carry the same error in their snapshots. Only misuse throws: a bad constructor option, a second background handler, a second interaction consumer or one after `dispose()` (`DISPOSED`), and one that rejects the returned promise instead, a per-call `timeout` that is not a number of milliseconds from 0 up.

`ChimeError` extends `Error`. Its `code` is the stable thing to branch on; its message reads `<what went wrong> (<operation>)` and is written by Chime, so a provider's error text never reaches a code or a message, and a provider's error is never kept as a `cause`. It also carries `operation` and `outcome` (`not-started`, `rejected` or `unknown`: whether native work may have happened).

| Code                                                           | Raised when                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INVALID_CONFIGURATION`                                        | A constructor option, a schema the adapter cannot carry, a `combine` pairing, a per-call timeout or a hook outside its provider is wrong.                                                                                                                                                                                                             |
| `INVALID_PAYLOAD`, `INVALID_ACTION`, `INVALID_TRIGGER`         | A payload, a badge count, a reply, an `id` or a `content` without text is refused (`INVALID_PAYLOAD`); an incoming action is undeclared or its input is missing or unexpected (`INVALID_ACTION`); a schedule time is not a finite number of epoch milliseconds or not in the future, checked again just before the SDK is called (`INVALID_TRIGGER`). |
| `ASYNC_VALIDATION_UNSUPPORTED`                                 | A schema validator returned a promise.                                                                                                                                                                                                                                                                                                                |
| `UNSUPPORTED_OPERATION`                                        | The adapter does not implement the operation or option.                                                                                                                                                                                                                                                                                               |
| `OWNERSHIP_CONFLICT`, `OWNERSHIP_MISMATCH`                     | Another Chime holds the SDK object; a reference belongs to another namespace or adapter.                                                                                                                                                                                                                                                              |
| `DISPOSED`, `RUNTIME_NOT_STARTED`                              | The Chime was disposed; `start()` was never called, or the start that was called has failed. A command that waited for a start that then failed answers the start's own code instead.                                                                                                                                                                 |
| `PERMISSION_REQUEST_CONFLICT`, `PERMISSION_REQUIRED`           | A request with other options is open; a `display`, `schedule` or presentation read the permission as denied and never called the SDK, or an adapter raised it for a missing system permission, as Expo's iOS badge write does.                                                                                                                        |
| `QUEUE_OVERFLOW`, `EXPIRED`                                    | The interaction queue is full; an interaction, a background push or a background action arrived or waited past its expiry.                                                                                                                                                                                                                            |
| `NATIVE_REJECTION`, `TIMEOUT`, `CANCELLED`                     | The SDK failed the call; the deadline passed; the caller's signal aborted.                                                                                                                                                                                                                                                                            |
| `OUTCOME_UNKNOWN`                                              | An earlier attempt may have taken effect: a command met an unknown one, or an uncertain interaction was retried without the flag.                                                                                                                                                                                                                     |
| `BACKGROUND_HANDLER_MISSING`                                   | A background action arrived and no background handler is registered, so nobody handled it.                                                                                                                                                                                                                                                            |
| `INTERACTION_CONSUMER_CONFLICT`, `BACKGROUND_HANDLER_CONFLICT` | A consumer or a different background handler is already registered.                                                                                                                                                                                                                                                                                   |
| `NOT_CURRENT`                                                  | The interaction is no longer in a state that allows the call.                                                                                                                                                                                                                                                                                         |

An `INVALID_PAYLOAD` names no field and carries no value, by design: a validator's issue text would quote the payload, and payload values never appear in a `ChimeError`. The `operation` says which stage refused it: `validate` for your own schema, `display.id`, `display.content`, `schedule.id` and `schedule.content` for the request itself, `badge.set` for a count, and `json.*`, `encode.*` and `decode.*` for the wire. To see which field your validator rejected, run the same validator on the same value in a test or a debug script and read its own issues.

### Seeing the raw SDK error

Chime classifies a failed SDK call as `NATIVE_REJECTION` and keeps none of its text, so a result alone cannot say why the SDK refused. The opt-in `onNativeError` option is the one place to read it. It is for development logging: the callback receives the SDK's raw error and `{ operation }`, and Chime stores nothing and forwards nothing.

```ts
import { Chime } from "@priemskiyyy/chime";

export const debugging = new Chime({
  adapter,
  schema,
  onNativeError: (error, { operation }) => {
    if (__DEV__) {
      console.warn("Chime", operation, error);
    }
  },
});
```

- Why did `push.register()` fail? A missing APNs entitlement, a wrong EAS project id and a missing `google-services.json` all surface as `NATIVE_REJECTION`, and the callback gets the SDK's own error for whichever it was, with `operation: "push.register"`.
- `operation` is the port that failed: `push.register`, `push.refresh`, `permissions.read`, `permissions.request`, `permissions.settings`, `display`, `schedule`, `displayed.list`, `displayed.dismiss`, `scheduled.list`, `scheduled.cancel`, `badge.read`, `badge.set`, `initial` for the press that launched the app, `start` for an adapter that throws or whose readiness rejects, and `background` for a background registration the SDK refuses.
- It runs synchronously, once per failing call. An error that is already a `ChimeError` is not reported, because it holds no SDK text. A callback that throws is contained and recorded as the diagnostic `observer.failed`. `ChimeError` still has no `cause`.
- Chime wraps the ports an adapter hands it, so most sites report. Four adapter sites catch the SDK's error themselves and report only a Chime error on the `error` event, so `onNativeError` never sees the raw one: Notifee's event handlers (`notifee.event`), OneSignal's foreground `display()` (`onesignal.foreground.display`), Expo's background task body (`expo.background.task`) and Expo's token read after a rotation (`expo.push.rotation`). An adapter that settles a refusal itself, as a `rejected` result, does not reach it either.
- The raw error can hold anything the SDK put in it, such as a token or a message. Log it in development and do not ship it to analytics.

## Foreground presentation

A notification that arrives while the application is open goes through the `foreground` option, a synchronous function that answers `{ action: "present" | "suppress" | "delegate" }`. It defaults to `delegate`. Only `present` takes `content`, the text for a data-only message. Its second argument is a `ForegroundContext`, `{ execution, presentation }`: what the Chime's `execution` option reads (both fields read `unknown` without the option), and who controls the presentation.

```ts
import { Chime } from "@priemskiyyy/chime";

export const withPolicy = new Chime({
  adapter,
  schema,
  foreground: (notification, { execution }) => {
    if (notification.type === "reminder") {
      return { action: "present" };
    }

    if (execution.interaction === "available") {
      return { action: "suppress" };
    }

    return { action: "delegate" };
  },
});
```

A data-only message brings its text with the decision:

```ts
import { Chime } from "@priemskiyyy/chime";

export const withContent = new Chime({
  adapter,
  schema,
  foreground: (notification) => {
    if (notification.type === "message") {
      return { action: "present", content: { title: "New message" } };
    }

    return { action: "delegate" };
  },
});
```

- `present` lets the original notification show where the SDK allows it. A data-only message (Firebase without a `notification` payload, an Expo background task body) is application-controlled: nothing has shown it, and it carries no text. Chime submits a local notification through the adapter that can display, with the message's own text, if it has any, and each field of the decision's `content` that is set replacing it; a field set to `undefined` keeps the message's own text. Chime copies the content. When neither a non-empty title nor a non-empty body results, nothing is displayed, and only the diagnostic `presentation.failed` records it (the error is `INVALID_PAYLOAD`). A permission read as denied fails it the same way, with `PERMISSION_REQUIRED`, see [Permission check](#permission-check). A message the provider shows itself is never presented by Chime, so `content` is ignored there. See [the data-only recipe](recipes.md#show-a-data-only-push).
- `suppress` shows nothing. `delegate` leaves the SDK's own behavior alone, which with Expo means the `foreground.delegate` option of `expo()` and, without it, nothing: the default policy therefore shows no remote push that arrives while an Expo app is open, until you answer `present` or pass `foreground: { delegate }`. Neither takes `content`: a decision that carries one does not compile, whether it is written inline or built elsewhere.
- A provider-managed alert that Chime cannot control always delegates: Chime can neither suppress it nor safely create a second alert. That holds for a payload the schema refuses too: it is reported on `invalid`, and an alert Chime does not control is still delegated, while one it does control is suppressed. A message without an envelope is `unrecognized` and always delegated. The application's own local notifications are never run through the policy: one that carries a reference this Chime decoded is presented as it is, also when an earlier process scheduled it. An expired remote notification is suppressed.
- A policy that throws suppresses and is reported as the diagnostic `presentation.policy-failed`. One that returns a promise suppresses too, and the types refuse it. The policy runs once per native occurrence, so a repeated delivery of the same message does not ask again.
- Background receipt never runs the policy. A background handler presents a data-only message with `context.present(content)`, see [background work](interactions.md#background-work).

## Events

`events.on(name, handler)` returns an unsubscribe function. Handlers observe; they never consume an interaction or acknowledge application work.

| Event                 | Payload                                                                                                                                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `received`            | `{ notification, native, execution, delivery, origin }`, with `notification` typed by the schema                                                           |
| `interaction`         | `{ interaction, native }`: every press, action and dismissal, foreground or background                                                                     |
| `registrationChanged` | The new push snapshot, for the first read and then only when the endpoints, `freshness` or `subscription` differ                                           |
| `invalid`             | `{ error }`: an envelope, an action or a reply the schema refuses                                                                                          |
| `unrecognized`        | `{ reason }`: no envelope, an unknown type or a future version, none of which reaches a typed handler                                                      |
| `error`               | `{ error }`: a `ChimeError` the runtime met outside a call, such as a full queue, a failed background handler or a background action that found no handler |

`native` is the SDK's own event object with its own type. `execution` is what the Chime's `execution` option read when the callback ran. `delivery` says which callback it was: `foreground` for the listener of a running app, and `background` for the background callback, which can run without a UI, and with Expo on Android also while the app is in front. Chime stamps both, and an adapter reports neither. Handler exceptions and rejected promises are contained. `received` fires before the OS lists the notification, so read `displayed.list()` after a tick, not inside the handler.

## Diagnostics

```ts
chime.diagnostics.on((entry) => {
  console.log(entry.sequence, entry.code);
});

chime.diagnostics.get().history;
```

An entry is `{ sequence, timestamp, code }` and nothing else: no notification data, content, token or reply text, so it is safe to log and to attach to a bug report. The `code` is one of the exported `DiagnosticCode` union: `observer.failed`, `adapter.cleanup-failed`, `adapter.ready-failed`, `execution.cleanup-failed`, `initial.failed`, `presentation.failed`, `presentation.policy-failed`, `interaction.completed`, `interaction.dropped`, `interaction.expired`, `interaction.failed`, `interaction.uncertain`, `operation.submitted`, `operation.unknown`, `operation.reconciled.submitted` and `operation.reconciled.failed`. `diagnostics.history` bounds how many entries `get().history` keeps; with the default of 0 it keeps none, and `sequence` still counts.
