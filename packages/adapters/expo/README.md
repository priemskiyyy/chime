# @priemskiyyy/chime-expo

Expo Notifications as one [Chime](https://github.com/priemskiyyy/chime/tree/main/packages/core) adapter: push registration, permission, foreground control, local display, one-shot scheduling, interactions and optional background work. You pass in the `expo-notifications` module your app already set up (and, for background work, `expo-task-manager`), so this package imports no SDK.

## Installation

```sh
pnpm add @priemskiyyy/chime @priemskiyyy/chime-expo
npx expo install expo-notifications
npx expo install expo-task-manager # only for background work
```

The declarations of `@priemskiyyy/chime-expo` import `expo-task-manager`, an optional peer. A project that compiles with `skipLibCheck: false` and does not install it gets TS2307 ("Cannot find module 'expo-task-manager'"), so install it there even without background work. Expo's base `tsconfig` sets `skipLibCheck: true`, which hides the error.

## Create a Chime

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
    push: { service: "native" },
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

chime.start().then((startup) => {
  if (startup.status === "failed") {
    console.warn(startup.error.code);
  }
});

export const enableNotifications = async () => {
  await chime.permissions.request();
  await chime.push.register();
};
```

Call `start()` at boot without `await` and keep its promise, see [the lifecycle](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#lifecycle); prompt and register from a user action. `platform` is React Native's `Platform.OS`, so one call builds the adapter on both platforms. `android` is used on Android and ignored on iOS. `importance: "high"` is what makes a message appear as a banner, see [getting started](https://github.com/priemskiyyy/chime/blob/main/docs/getting-started.md#create-the-chime): with the default importance Android showed a foreground notification in the shade only (observed on an emulator, not on a physical device). Any other platform (`web`, `windows`, `macos`) throws `INVALID_CONFIGURATION` when `expo()` is called; use the mock from `@priemskiyyy/chime/mock` there.

Add the task if the app handles data-only pushes while it is closed:

```ts
import { Chime } from "@priemskiyyy/chime";
import { expo } from "@priemskiyyy/chime-expo";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

export const chime = new Chime({
  adapter: expo({
    sdk: Notifications,
    platform: Platform.OS,
    push: { service: "native" },
    android: {
      channel: { id: "messages", name: "Messages", importance: "high" },
    },
    background: { manager: TaskManager, task: { id: "chime.notifications" } },
  }),
  schema,
});

// In the app entry, before React mounts: this defines the task synchronously.
chime.registerBackgroundHandler(async (event) => {
  // event.kind is "received" or "action"
});
```

Once the Chime has started, `chime.native.adapter` is the `Notifications` module you passed, and `chime.push.get().endpoints` are typed `ExpoEndpoint` values: `expo-token`, `apns-token` or `fcm-token`.

## Options

| Option       | Type                                                            | Description                                                                                                                                                                                                                                                                                                                                                   |
| ------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sdk`        | `ExpoLike`                                                      | The `expo-notifications` module, `import * as Notifications from "expo-notifications"`. Nothing on it is called until the Chime starts.                                                                                                                                                                                                                       |
| `platform`   | `PlatformOS`                                                    | React Native's `Platform.OS`. `"ios"` and `"android"` build the adapter; any other value throws `INVALID_CONFIGURATION`.                                                                                                                                                                                                                                      |
| `push`       | `{ service: "expo"; project: { id } } \| { service: "native" }` | `expo` returns an Expo push token for the EAS project. `native` returns the APNs token on iOS and the FCM token on Android.                                                                                                                                                                                                                                   |
| `android`    | `{ channel: { id; name; importance? } }`                        | Read on Android, ignored on iOS. Created at start and used by `display` and `schedule` unless a request names another channel. `importance` is `"low"`, `"default"` (when left out) or `"high"`, and only `"high"` shows a heads-up banner. Without `android` Expo's own fallback channel is used, so a missing channel is not an error here, unlike Notifee. |
| `foreground` | `{ delegate: NotificationBehavior }`                            | What the system does with an original foreground notification Chime hands back: one with no Chime envelope, or one your `foreground` callback delegates. Without it the notification is not shown. Until the Chime starts, Expo decides: 58 shows a notification in the open app, and 57 does not.                                                            |
| `background` | `{ task: { id }; manager: ExpoTaskManagerLike }`                | The `expo-task-manager` module and the task name Chime defines and registers on `registerBackgroundHandler()`. Adds the `background` operation; background actions need Android.                                                                                                                                                                              |

## What it maps

| Chime                                 | Expo                                                                                                                                                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `permission.read`                     | `getPermissionsAsync()`; `canAsk` is `no` once authorized, `unknown` for provisional and ephemeral, and Expo's `canAskAgain` otherwise                                                                      |
| `permission.request`                  | `requestPermissionsAsync({ ios: { allowAlert, allowBadge, allowSound, allowProvisional } })`                                                                                                                |
| `push.register`, `push.refresh`       | `getDevicePushTokenAsync()`, then with `service: "expo"` `getExpoPushTokenAsync({ projectId, devicePushToken })`; rotations arrive through `addPushTokenListener()`                                         |
| `display`                             | `scheduleNotificationAsync({ identifier, content, trigger: null })`, with `{ channelId }` as the trigger on Android                                                                                         |
| `schedule`                            | `scheduleNotificationAsync` with a `{ type: "date", date }` trigger holding the absolute millisecond timestamp                                                                                              |
| `displayed.list`, `displayed.dismiss` | `getPresentedNotificationsAsync()` filtered to Chime's identifiers, `dismissNotificationAsync(id)`                                                                                                          |
| `scheduled.list`, `scheduled.cancel`  | `getAllScheduledNotificationsAsync()` filtered to Chime's identifiers, `cancelScheduledNotificationAsync(id)`                                                                                               |
| `badge.read`, `badge.set`             | iOS only: `getBadgeCountAsync()`, `setBadgeCountAsync(count)`                                                                                                                                               |
| `background`                          | `manager.defineTask(task.id, ...)`, then `registerTaskAsync(task.id)`                                                                                                                                       |
| received and foreground control       | `addNotificationReceivedListener()` and `setNotificationHandler()`                                                                                                                                          |
| the envelope of a received push       | The first string at `chime` in `content.data`, then on iOS `trigger.payload` (the root, then a `body` object), then on Android `trigger.remoteMessage.data`; a local notification reads `content.data` only |
| interactions                          | `addNotificationResponseReceivedListener()`, and `getLastNotificationResponseAsync()` once for the press that launched the app                                                                              |
| Android channel, at start             | `setNotificationChannelAsync(id, { name, importance })`, with `importance` from `android.channel.importance`: `AndroidImportance.LOW`, `DEFAULT` (when left out) or `HIGH`                                  |
| action categories, at start           | `setNotificationCategoryAsync(`${namespace}.${type}`, actions)` for each schema entry that declares actions                                                                                                 |
| `settings.open`                       | Not implemented: Expo has no call for it, so `permissions.openSettings()` answers `UNSUPPORTED_OPERATION`. Use React Native's `Linking.openSettings()`.                                                     |
| `ios.thread`, `android.group`         | Refused with `UNSUPPORTED_OPERATION`, so they are never dropped silently: Expo SDK 57 has no field for them, and the adapter does not use the one of 58.                                                    |
| background actions                    | Refused with `INVALID_CONFIGURATION` when the Chime is constructed (`schema.action`) unless the platform is Android and `background` is set: iOS cannot run an action while the app is closed.              |

Chime content is `title`, `body` and `subtitle`. Sound, image, badge, priority and interruption level are never set. Repeating, calendar and interval triggers are never produced.

## Behavior

- Creating the adapter calls nothing. `start()` installs the three listeners and the foreground handler, creates the channel and registers the categories. `dispose()` removes the listeners and clears the handler with `setNotificationHandler(null)`.
- One running Chime owns the `Notifications` module (and the task name): a second one fails to start with `OWNERSHIP_CONFLICT` until the first is disposed.
- Disposal during startup removes whatever was installed and installs nothing further. Native work already started, such as a channel or category, is not rolled back.
- The background task is defined before `registerBackgroundHandler()` returns and the Chime checks that the name is free: a task you defined yourself under that name is `OWNERSHIP_CONFLICT`, never replaced. A native task definition cannot be removed, so a later Chime on the same task manager reuses it and only swaps what runs behind it; a disposed Chime's payloads are dropped. The record of what Chime defined is a versioned global (`__priemskiyyy_chime_expo_tasks_v1`), so a module evaluated again over the same manager, such as a second installed copy or a reload of this package, finds its task instead of reporting `OWNERSHIP_CONFLICT`; a reload was simulated by resetting the module registry in tests, not run in Fast Refresh. A registration that is aborted before the definition leaves no claim behind, so a later one still defines it.
- Where the envelope is read: iOS builds `content.data` of a remote push from the payload's `body` key alone (the Expo push service sends the message's `data` there), so a raw APNs push with `chime` at the payload root has an empty `content.data`. The adapter falls back to `trigger.payload.chime`, then `trigger.payload.body.chime`, on iOS, and to `trigger.remoteMessage.data.chime` on Android, where `expo-notifications` already copies a raw FCM data map into `content.data` unless `data.body` is valid JSON, in which case `content.data` is that parsed body and `data.chime` is only in the remote message. The first string wins and a value that is not a string is skipped. The background task payload needs no fallback: its `data` is the whole APNs payload without `aps` on iOS and the FCM data map on Android, and the adapter reads `chime` there and in the JSON of `dataString`, which Expo fills from `body` on Android. On Expo SDK 57 a field `dataString` of the message itself takes that place, and on 58 it is ignored. This follows the pinned iOS and Android source and the type declarations. Both iOS shapes were found on an iOS simulator with `xcrun simctl push`, which is not APNs; the Android shape and a physical device were not run.
- Data-only pushes reach the background task only. A task payload without a `notification` is `application-controlled` and carries no text, so call `context.present({ title })` in the background handler to show it through `scheduleNotificationAsync()` with a null trigger; without a non-empty `title` or `body` Chime refuses with `INVALID_PAYLOAD`. A payload that has a `notification` is the system's, and Chime never presents it. This path was not run on a device.
- Interactions carry no expiry of their own. A background action runs with core's full background time, up to 10 seconds or the notification's own `expires`; the short window `received` observations carry belongs to Expo's foreground handler only.
- Foreground: `present` shows banner and list without a badge. On iOS it makes no sound. On Android the channel decides about the sound, because Expo marks a notification that may make none as silent, and Android shows no banner for a silent one; `suppress` shows nothing; `delegate` uses `foreground.delegate`, or shows nothing without it. A notification without a Chime envelope is always delegated.
- A schema entry that declares actions installs all of them, in order, under the category `${namespace}.${type}` on both platforms, because Expo attaches action buttons through categories. Every notification of that type is displayed with that category, so it always shows every action its type declares.
- With `service: "native"` a rotated token is published directly. With `service: "expo"` a rotation publishes a stale state with no endpoints, then reads the Expo token again; a failed read leaves it stale and emits a `NATIVE_REJECTION` error event. The first token of an installation is no rotation: when it is announced before the request that made it answers, that request uses it, and nothing stale is published.
- The adapter checks no permission before `scheduleNotificationAsync()`. The core does: it fails `display`, `schedule` and a presented notification with `PERMISSION_REQUIRED` when a `getPermissionsAsync()` read made for that call says `denied`, see [the permission check](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#permission-check). Android channel importance and iOS Focus are not read. This ran on an Android emulator, an iOS simulator and [two phones](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md#run-on-two-phones).
- On Android 13 and later Expo reads `denied` before the first prompt, not `not-determined`, with `canAsk` `yes`, so `display` and `schedule` fail with `PERMISSION_REQUIRED` until `permissions.request()` has been called, see [the permission check](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#permission-check). iOS reads `not-determined` before the first prompt, by the SDK's source and on the iOS simulator. Observed on an emulator and a simulator, not on a physical device.
- Android restarted the app each time the person turned notifications off in Settings on an emulator, so the app reads `denied` at the next launch, see [the run](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md#run-on-an-android-emulator).
- A text reply leaves Android's notification with an endless "sending" spinner until the app updates or removes it, see [replies on Android](https://github.com/priemskiyyy/chime/blob/main/docs/interactions.md#replies-on-android). `ref` is `null` for a notification the OS presented itself from a push, and Chime cannot dismiss that one.
- A notification the OS delivered while the app was in the background raised no `received` event on an Android emulator, so read `displayed.list()` and `scheduled.list()` again when the app returns to the front.
- The badge is for iOS only. On Android `setBadgeCountAsync(0)` calls `cancelAll()`, which removes every notification that the app shows, and `getBadgeCountAsync()` answers what the running process wrote last, so a new process reads 0 (`BadgeHelper.kt` of the pinned version, and seen on a Galaxy A14). The adapter calls neither there: `badge.read` and `badge.set` are not in `chime.operations`.
- A false from `setBadgeCountAsync()` is `PERMISSION_REQUIRED` while badge permission is denied or disabled, and `UNSUPPORTED_OPERATION` otherwise.
- An iOS authorization status this adapter does not know reads as `unknown`. On Android the per-setting alert, badge and sound states are `unknown`.
- `canAsk` is Expo's `canAskAgain` only where that answers the question. Reading Expo's source, iOS computes `canAskAgain` as "not denied", so it would read true for an authorized or provisional state where `request()` cannot show a prompt: the adapter reads `no` once authorized, `unknown` for provisional and ephemeral (the system may still offer an upgrade), and `canAskAgain` for not-determined, denied and an unrecognized status, which is `yes` before the first answer and `no` after a denial. On Android 13 and later it turns `no` once the system will not show the dialog again, and on Android below 13, or in an app that targets below 13, `requestPermissionsAsync()` only reads the state. This was not run on a device.

## What it cannot do

- **Expo keeps the last press until your app clears it.** The launch read can return a press the app already handled after a JavaScript reload or when another Chime starts in the same process. This adapter never calls `clearLastNotificationResponse()`; call it yourself once a press is handled. A press that reaches both the listener and the launch read at start is delivered once, by core's occurrence ledger. Press evidence is heuristic: a second press on the same notification later counts as another press.
- **Disposal is not rollback.** It does not unregister the device token, unregister the task, delete the channel or categories, cancel scheduled notifications, dismiss shown ones or restore a foreground handler you had set. After disposal the task stays registered natively and its payloads are dropped.
- **Android can hand one event to both the live listener and the task.** `expo-notifications` runs the registered task and then the live listeners for one custom action tap. For a push it posts the live delivery to a service and runs the task right after, so the task probably arrives first; Expo does not state the order. A push that carries an FCM message id is named from it on both paths (`messageId` on the task payload, `request.trigger.remoteMessage.messageId` on the live notification), so the core drops whichever sighting comes second, in either order and however far apart. A push with no id in both payloads, such as any iOS push or a message FCM did not number, is matched on its Chime envelope for about two seconds, and only the task's copy is dropped: a task that arrives first still delivers its own `received`, and a push without a Chime envelope is never matched. An action tap has no shared id, so the adapter remembers what either path delivered for about two seconds and drops the second sighting, which makes a tap run its handler once and a foreground action queue once. An action is matched on the notification id and date, the action name and the reply text, so a different reply or a tap after the window is a new tap. This follows the pinned Kotlin source of `ExpoHandlingDelegate` and `FirebaseMessagingDelegate`; it was not run on a device.
- **Rejections are not proof.** A rejected `scheduleNotificationAsync()` is a `failed` submission with `NATIVE_REJECTION`, and its `error.outcome` stays `unknown`, because Chime cannot tell whether Expo scheduled the notification before it rejected. It does not lock the notification: the next command for that id runs. Only a timeout or a cancellation after the call reached Expo leaves an `unknown` result that blocks the id.
- **Dates are absolute.** `trigger: { at }` is sent as a millisecond timestamp, so time zones and daylight saving do not move it. iOS truncates it to whole seconds, so a date less than a second ahead can be refused by the OS. Apple also limits the number of pending local notifications per app.
- **One channel, fixed importance.** Android lets an app change only the name and description of a channel after it exists, so `android.channel.importance` takes effect only where the channel is first created: an install that already has the channel keeps its importance until the person changes it in Settings or the app uses a new channel id. A request that names a channel Chime did not create goes to Expo's fallback channel when that channel does not exist, and without `android.channel` no channel is created at start.
- **A failed device token request is remembered.** Expo's `getDevicePushTokenAsync()` keeps the promise of its native request and clears it only when it succeeds. After one rejection, such as no network on Android or a missing entitlement on iOS, every later `push.register()` and `push.refresh()` gets that same rejection until the JavaScript starts again, so a retry in the same run cannot succeed. This follows from the JavaScript source of the pinned version.
- **A tap can carry less than its push.** Android builds the response for a push that the system showed from the intent alone. When its FCM data has a `body` that is valid JSON, that parsed body is all of `content.data`, and there is no remote message to look into, so a `chime` beside it is not found and the tap is reported as `unrecognized`. Do not send a JSON `body` beside `chime` in raw FCM data. This follows from the Java source of the pinned version and was not run on a device.
- **`getLastNotificationResponseAsync()` is deprecated** in the Expo SDK this package targets, in favour of the synchronous `getLastNotificationResponse()`. The adapter still calls it.

## Tests

- **Ran**: the Chime conformance suite and the adapter's own tests against in-process fakes of expo-notifications and expo-task-manager, covering the mapping above, platform handling, token rotation and the token events iOS echoes, listener cleanup, disposal during startup, launch and live press ordering, one event reaching both the listener and the task, task definitions and payload shapes, and the envelope read from `content.data`, the iOS push payload and the Android remote message in the order above; type contracts against the declarations of expo-notifications 57.0.21 and 58.1.12 and of expo-task-manager 57.0.20 and 58.0.17, with negative checks that a drifting SDK shape fails to compile. The behavior of the native modules above (token events, date trigger units, the channel fallback) was read from their pinned source, not executed.
- **Ran on an emulator and a simulator**: the Relay example, a Release build with this adapter over the real `expo-notifications`, on an Android 16 arm64 emulator and an iOS 26.5 simulator on 2026-10-02: permission prompts and Settings changes, display, a 10 second schedule, lists, cancel, presses, an inline text reply, and raw pushes sent with `xcrun simctl push`. The lists are in [the verification page](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md#native-evidence).
- **Ran on two phones**: the same example on a Samsung Galaxy A14 with Android 15 and an iPhone 12 Pro with iOS 18.3, on 2026-12-28 and 2026-12-29, without a push. With 70 notifications planned, the iPhone kept the 64 soonest and `scheduled.list` said so. On 2026-12-30 both phones ran it with Expo SDK 58 too: presses, a planned reminder and a reply, also after the process had been killed. The lists are in [the verification page](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md#run-on-two-phones).
- **Did not run**: OEM battery managers, APNs (a push token and a real APNs delivery), FCM or the Expo push service (so a raw FCM data message is read from source and types, not sent, and the iOS payloads were handed to a simulator, not delivered by APNs), Alerts off with Sounds on, provisional authorization, Focus, `expo-task-manager` executing a headless task, or the three-second foreground handler window. Fake SDK tests are not device tests.

## License

[MIT](https://github.com/priemskiyyy/chime/blob/main/LICENSE)
