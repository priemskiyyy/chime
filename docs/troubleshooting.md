---
description: "Fix common Chime problems: a consumer that never runs, a start that fails, a display that shows nothing, permission and token surprises, data-only pushes, background handlers and ownership conflicts."
---

# Troubleshooting

Start with the state Chime already keeps. It records a reason for most things that do not happen, so there is rarely a need to guess.

```ts
console.log(chime.status.get());
console.log(chime.permissions.get());
console.log(chime.push.get());
console.log(chime.interactions.get());
console.log(chime.diagnostics.get().history);
```

`status.error`, `permissions.error` and `push.error` are `ChimeError`s whose `code` says what to fix, see the [error codes](api.md#results-and-errors). Set `diagnostics: { history: 50 }` when you build the Chime to keep recent entries; the default keeps none. Subscribe to `chime.events.on("error", ...)`, `"invalid"` and `"unrecognized"` while you debug. A failed display is a returned result and easy to ignore, so while you build also log what the runtime records, redacted and without any content:

```ts
chime.diagnostics.on(console.log);
```

## A consumer never runs

An interaction waits in the queue, `chime.interactions.get()` shows it as `pending`, and the handler is never called. Check, in this order:

1. **There is no consumer.** `chime.interactions.consume(...)` was never called, or its registration was disposed, or no component calls `useNotificationConsumer`. A second one throws `INTERACTION_CONSUMER_CONFLICT`, so look for a screen that registers on every mount, see [React](react.md#consume-interactions).
2. **The consumer is not ready.** `ready: false` holds everything. Set it once navigation is mounted and session hydration finishes.
3. **The Chime has not started.** Dispatch begins when `start()` completes. Read `chime.status.get()`: a `failed` start is retried by calling `start()` again.
4. **The app reads as behind.** With an `execution` option, a press waits while its `phase` reads `background`, see [execution](interactions.md#execution). A Pulse that was disposed in the background reads so for good: dispose the Chime first.
5. **The interaction never entered the queue.** An action the schema does not declare, or a reply its validator refuses, is reported on the `invalid` event, and a full queue on the `error` event with `QUEUE_OVERFLOW`. A dismissal and a background action are not queued at all. With [Firebase and Notifee](adapters.md#send-data-only-messages-to-the-pair) a tap on a notification that the system showed itself does not arrive on Android, and not always on iOS: send data-only messages.
6. **It expired.** Interactions live 24 hours, or until the notification's own `expires`.
7. **Its scope was left.** A press that arrived under a `scope` is dropped when the consumer names another one or `null`, and `chime.diagnostics` says `interaction.dropped`. An application that passes `null` while the same session loads again drops its own presses: keep the key and turn `ready` off, see [the consumer](interactions.md#the-consumer).

A `failed` or `uncertain` interaction is parked on purpose and needs `retry` or `discard`, see [the queue](interactions.md#the-queue).

## A call rejects, or answers `OUTCOME_UNKNOWN`

Expected failures are results, so a promise that rejects means misuse. `display`, `schedule`, `displayed.dismiss`, `scheduled.cancel` and `badge.set` reject with `INVALID_CONFIGURATION` when `timeout` is not a number of milliseconds from 0 up, and the error's `operation` names it, for example `display.timeout`.

A command that resolves `failed` with `OUTCOME_UNKNOWN` met an earlier command for the same `id` that timed out or was cancelled after it reached the SDK, so Chime keeps the id closed until that call settles, see [results and errors](api.md#results-and-errors). Check `displayed.list()` or `scheduled.list()` for what exists, or use another `id`.

## A press arrives twice, or not at all

Occurrence ids are evidence, not a guarantee. Repeats are collapsed when the SDK gives an id, and some ids are heuristic:

- **Expo** keeps the last press until your app clears it. After a JavaScript reload, the launch read can return a press already handled. Call `Notifications.clearLastNotificationResponse()` yourself once you handle a press.
- **Expo** on Android can hand one action tap to both the live listener and the registered task, and the adapter drops the second sighting, see [the Expo README](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/expo/README.md).
- **Notifee** can report the launching press from both `getInitialNotification()` and the foreground listener. Chime keeps one, matching on the notification id, so a deliberate second press soon after can be dropped too. On Android a press taken while the app is alive but not resumed goes to Notifee's global background slot, which Chime's `start()` takes over; do not install another `onBackgroundEvent` handler after it, or those presses are lost.
- **Firebase** uses `messageId`, so a repeat of the same id within a day in one Chime is dropped.
- **OneSignal** has no getter for the press that launched the app. Start Chime early in bootstrap so the click listener exists.

- **A recreated Chime or an Android restore** can hand over the press that launched the app a second time, see [what this does not guarantee](interactions.md#what-this-does-not-guarantee).

Make the effect idempotent where it matters, see [idempotent background actions](recipes.md#idempotent-background-actions).

## `new Chime` throws

It throws `INVALID_CONFIGURATION`, and the message says what is allowed.

- **An option is out of range or malformed**, for example `diagnostics.history must be a whole number from 0 to 10000.`
- **The schema asks for more than the adapter carries.** The message names the adapter, the notification type, the action and the fix. Use an adapter that supports it, or drop the action, see [what each one implements](adapters.md#what-each-one-implements).

An adapter or `combine` can throw the same code before the Chime exists: `notifee()` on Android without `android.channel`, any adapter on `web`, `windows` or `macos` (see [the web](getting-started.md#on-the-web)), and a `combine` pair that cannot join (see [Firebase with Notifee](adapters.md#firebase-with-notifee)).

## `start()` fails

`await chime.start()` resolves `{ status: "failed", error }`, and `chime.status.get().state` is `failed`. A later `start()` tries again. A command that was waiting for that start fails with the same code and never reaches the SDK, so an unawaited `start()` still shows its failure in the commands, and in the promise you kept.

| Code                    | Cause and fix                                                                                                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OWNERSHIP_CONFLICT`    | Another Chime already holds the same SDK object, or the same task name. Dispose it first, or keep one Chime per application. Fast refresh that re-evaluates the module creates a second one. |
| `INVALID_CONFIGURATION` | The adapter refused the schema while acquiring, for example a Notifee action named `default`, which Notifee reserves for pressing the notification body.                                     |
| `TIMEOUT`               | The adapter was not ready within 10 seconds. Check what its setup waits for, such as a channel or a category.                                                                                |
| `NATIVE_REJECTION`      | The SDK failed during setup, such as creating a channel. Check that the native module is linked: React Native Firebase and Notifee need a development build or a bare app, never Expo Go.    |
| `DISPOSED`              | The Chime was disposed. Create a new one.                                                                                                                                                    |

## A display shows nothing

`submitted` means the SDK accepted the call. It does not mean anything is visible. If `display` or `schedule` resolved `failed`, `result.error.code` says why:

- **`PERMISSION_REQUIRED`**: Chime read the permission as `denied` and never called the SDK, see [the permission check](api.md#permission-check). Call `permissions.request()` unless `permissions.get().canAsk` is `no`, and then send the person to Settings. On Android 13 and later it also blocks a first `display` before any prompt, see [Permission looks wrong](#permission-looks-wrong).
- **`RUNTIME_NOT_STARTED`**: `start()` was never called, or the start that was called has failed. A command made while `start()` is in flight waits for it, and when that start fails the command fails with the start's own code instead.
- **`INVALID_PAYLOAD`**: the `operation` says which stage refused it, such as `display.id`, `display.content` (no non-empty title or body) or `validate` for your schema. It names no field and quotes no value, so run your validator on the same value, see [the API](api.md#results-and-errors).
- **`INVALID_TRIGGER`**: `trigger.at` is not a finite number of epoch milliseconds, or it is not in the future when the call is made or just before the SDK is called. A `Date` is not accepted: pass `date.getTime()`.
- **`TIMEOUT` with outcome `not-started`**: the permission read outlasted the command's `timeout`, and the SDK was never called.

If it resolved `submitted` and nothing appeared, what is left is what Chime does not see:

- **Permission that is not a known denial.** Chime lets `not-determined`, `provisional`, a failed or silent read and an open prompt through, see [the permission check](api.md#permission-check). `not-determined` shows nothing until the person is asked, and `provisional` delivers quietly, with no banner or sound.
- **No banner on Android.** A channel with the default importance shows a foreground notification in the shade only. Set `android.channel.importance: "high"`, see [create the Chime](getting-started.md#create-the-chime). A device that already has the channel keeps its importance until the person changes it in Settings or the app uses a new channel id.
- **System rules.** Android channel importance, a channel the person blocked or deleted after `start()` (Chime creates the channel once, at start, and never reads it again), iOS Alerts off with Sounds on, iOS Focus and notification summary, and Do Not Disturb are not read, and none of them changes `submitted`.
- **Android channel.** Notifee needs `android.channel` in its options and throws `INVALID_CONFIGURATION` without it when the adapter is built, and it creates only that channel. A channel named only on a request must exist already. Expo falls back to its own channel when none is given.
- **Actions on iOS.** Expo and Notifee register a type's buttons as the category `${namespace}.${type}` when the Chime starts, and every notification of that type shows all of them.
- **Foreground.** A notification that arrives while the app is open follows the `foreground` policy, and with Expo a delegated one shows only with `foreground: { delegate }`, see [foreground presentation](api.md#foreground-presentation).
- **Expo Go.** Test on a development build, on a device, see [first native setup](getting-started.md#first-native-setup).

## Permission looks wrong

- **`authorization: "unknown"`** is a real value, and `status` tells its meanings apart. A failed refresh keeps the last known `authorization` and is never turned into `denied`. Test `canAsk === "yes"`, never the value alone, see [the permission](api.md#permission).
- **`PERMISSION_REQUIRED`** from `display` or `schedule` means the SDK answered `denied` to a read made for that call. `permissions.get()` shows what Chime saw, and a stale snapshot cannot let a command through or block one, see [the permission check](api.md#permission-check). Only `authorization` blocks: `authorized` with `settings.alert` `disabled` is submitted.
- **The snapshot is behind what Settings says.** Settings changes raise no event, so the snapshot catches up when Chime reads again. Without an `execution` option, call `permissions.refresh()` on resume and after `openSettings()`, see [the permission](api.md#permission).
- **Android 13 and later, Expo or Notifee: `display` and `schedule` fail with `PERMISSION_REQUIRED` before the first prompt.** Neither reports `not-determined` on Android, so an app that was never asked reads `denied`. Call `permissions.request()` first, see [the permission check](api.md#permission-check). React Native Firebase's `hasPermission` reports whether notifications are enabled, so before the first prompt on newer Android versions it can read as `denied` too.
- **iOS, `display` before the first prompt.** The permission reads `not-determined`, so Chime lets the call through and the OS hands the notification to the app, but the person sees no banner (observed on an iOS simulator, see [the run](verification.md#run-on-an-ios-simulator)).
- **Android restarts the app when the person turns notifications off in Settings.** The app then never sees the change and reads `denied` at the next launch (observed on an emulator, see [the run](verification.md#run-on-an-android-emulator)). iOS keeps the process alive. Not run on a physical device.
- **`request()` after a denial** resolves a snapshot and does not prompt where the OS will not, see [the permission](api.md#permission). `permissions.openSettings()` is Notifee on Android only, so use `Linking.openSettings()` elsewhere.
- **`permissions.request()` answers `UNSUPPORTED_OPERATION`** when the adapter has no way to ask: Firebase on Android, which is why you pair it with Notifee.
- **`PERMISSION_REQUEST_CONFLICT`** means a request with other options is already open. Await the first.
- Chime starts a permission read at `start()` and never asks for it. A prompt only appears when you call `request()`.

## No push token

- `push.register()` and `push.refresh()` are the calls that read an address. `start()` does not.
- A token that rotated while your app was not running raises no event: call `push.refresh()` at every launch, see [push registration](api.md#push-registration).
- `push.get().error` says why as a Chime error, and a failed read is usually `NATIVE_REJECTION`. Expo with `service: "expo"` needs `project.id` of the EAS project. A token can exist while permission is denied, and an opted-out OneSignal subscription keeps its endpoints, so a token is not a promise that an alert can be shown.

A missing APNs entitlement, a wrong EAS project id and a missing `google-services.json` all surface as the same `NATIVE_REJECTION`. To see which it was, log the raw error with `onNativeError` while you develop, see [seeing the raw SDK error](api.md#seeing-the-raw-sdk-error).

## A push arrives and nothing happens

Chime ignores messages that are not its own: the SDK must hand over a string at `chime` in the message's custom data, see the [wire protocol](protocol.md#encode-on-the-sender). Subscribe to `events.on("unrecognized", ...)` and `events.on("invalid", ...)` to see why one was dropped: a missing envelope, an unknown type, a future version, a payload the schema refuses or a message over 4,096 bytes.

With Expo, `unrecognized` with `missing-envelope` means no string `chime` was found where Expo exposes the push. Check that the key is exactly `chime`, that its value is a string and not a nested object, and that it sits at one of the places in [the provider table](protocol.md#encode-on-the-sender).

A message with a `notification` payload is shown by the system, never by Chime, and the `foreground` policy cannot change that. A message without one is data-only: it carries no text, so Chime shows nothing unless you bring it. A `present` decision or a `context.present()` call without a non-empty `title` or `body` is refused with `INVALID_PAYLOAD`, and on the foreground path only the diagnostic `presentation.failed` records it. A permission read as `denied` refuses a presentation the same way, with `PERMISSION_REQUIRED`. Bring the text as in [show a data-only push](recipes.md#show-a-data-only-push). If it still shows nothing, check that the adapter can display (Firebase alone cannot; pair it with Notifee) and that the message really has no `notification` payload. What FCM shows in the foreground is in [the Firebase README](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/firebase/README.md).

## The background handler never runs

- Call `registerBackgroundHandler()` at the application entry point, before React renders, so a message that wakes a terminated app finds a handler. It returns a failure when the adapter has no background support. A background action that comes before it raises `BACKGROUND_HANDLER_MISSING` on the `error` event.
- Whether the operating system runs the handler at all is not Chime's to promise. Android's force-stop and iOS's headless limits decide. On a Galaxy with Firebase and Notifee the handler ran for a killed app and in Doze, and not for a force-stopped one, see [the run](verification.md#run-on-a-galaxy-with-real-pushes). iOS was not exercised.
- Notifee and Firebase each keep one global background slot per process, so a handler you install replaces Chime's and the other way round, see [Firebase with Notifee](adapters.md#firebase-with-notifee). After disposal the retained handler stays but drops every event. A launch from a closed app runs a handler in a fresh JavaScript runtime that has not started a Chime, so entry-point registration stays your job.
- The handler is skipped for two reasons that are Chime's: a push or action already past its native expiry or its envelope's `expires` is refused with `EXPIRED` on the `error` event, compared with the device's clock, and the app's own notification reported back while the app is backgrounded raises `received` and never runs the handler.
- Expo needs `expo-task-manager` and a task name that no other task uses; a task you defined under that name is an `OWNERSHIP_CONFLICT`. Background actions on Expo need Android.

## Scheduling

- `INVALID_TRIGGER` is a returned result, see [above](#a-display-shows-nothing). iOS truncates the time to whole seconds, so a time less than a second ahead can be refused by the OS.
- Delivery time is the system's decision. On Android, Notifee uses WorkManager, so delivery can be late.
- **Planned notifications are missing on iOS, although `schedule` answered `submitted`.** The system keeps only the 64 soonest of an app, see [local commands](api.md#local-commands).
- **The lists are behind the OS.** The event stream does not report a notification delivered while the app was not running, so read the lists when the app returns to the front and again right before an action that depends on them, see [local commands](api.md#local-commands).
- **A text reply leaves a "sending" spinner on Android.** Dismiss the notification or display it again after the consumer handles the reply, see [replies on Android](interactions.md#replies-on-android).

## Hooks

- **`Chime hooks must be used within a ChimeProvider`**: render the component below `<ChimeProvider chime={chime}>`.
- **TypeScript refuses `chime` on the provider, or hooks are untyped**: add the `Register` augmentation for `@priemskiyyy/chime-react` in a file TypeScript includes, see [React](react.md#set-up).
- **A hook reads `idle` or `uninitialized` after hydration**: the Chime has not started. Hooks never start it.

## Still stuck

Check the adapter README's caveats first, then the [verification matrix](verification.md), which says what has and has not been shown to work. For a bug report, see [SUPPORT.md](https://github.com/priemskiyyy/chime/blob/main/SUPPORT.md): include the diagnostics around the problem and the versions of Chime, the adapter and the SDK. Diagnostics carry no notification content, so they are safe to share.
