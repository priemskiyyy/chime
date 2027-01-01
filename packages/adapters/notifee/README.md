# @priemskiyyy/chime-notifee

Notifee as [Chime](https://github.com/priemskiyyy/chime/tree/main/packages/core)'s local presenter: display, scheduling, owned lists and cancellation, actions and replies, initial opens, background events and the iOS badge. Use it on its own for local notifications, or pair it with Firebase through `combine` so Notifee shows what Firebase registers for. You pass in the Notifee module your application initialized, so this package imports no SDK.

## Installation

```sh
pnpm add @priemskiyyy/chime @priemskiyyy/chime-notifee @notifee/react-native
```

## Create a Chime

```ts
import notifeeSdk from "@notifee/react-native";
import { Chime, notification } from "@priemskiyyy/chime";
import { notifee } from "@priemskiyyy/chime-notifee";
import { Platform } from "react-native";
import { z } from "zod";

export const chime = new Chime({
  adapter: notifee({
    sdk: notifeeSdk,
    platform: Platform.OS,
    android: {
      channel: { id: "messages", name: "Messages", importance: "high" },
    },
  }),
  schema: {
    message: notification({
      schema: z.object({ conversation: z.string() }),
      actions: {
        reply: {
          title: "Reply",
          execution: "foreground",
          input: z.string(),
          text: { placeholder: "Message", submit: "Send" },
        },
      },
    }),
  },
});

chime.start();
```

Call `start()` at boot without a top-level `await`, see [the lifecycle](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#lifecycle). `platform: Platform.OS` is all it takes to build the adapter for both platforms: the `android` options are used only on Android, and `ios` or `android` are the only values accepted. Any other platform throws `INVALID_CONFIGURATION` naming `notifee` when you call `notifee()`.

Once the runtime has started, `chime.native` is an `available` snapshot whose `adapter` is `typeof notifeeSdk`. Construction calls nothing on Notifee: `start()` and `registerBackgroundHandler()` acquire it, and disposing releases what Chime took.

## Paired with Firebase

Firebase registers the device and receives pushes, Notifee presents and owns every interaction. `combine({ transport, presenter })` joins them, see [Firebase with Notifee](https://github.com/priemskiyyy/chime/blob/main/docs/adapters.md#firebase-with-notifee) for the setup and the rules of the pair, including the combined adapter's id: a notification scheduled while Notifee ran alone is no longer recognized after you pair it, and the other way round.

**Data-only messages.** A Firebase message without a `notification` payload carries the envelope and no text, so Notifee has nothing to show until your code brings it, with the `foreground` policy in the foreground or `context.present({ title, body })` in the background, see the [recipe](https://github.com/priemskiyyy/chime/blob/main/docs/recipes.md#show-a-data-only-push). Neither path was run on a device.

## Options

| Option                       | Required | Meaning                                                                                                                                                                                                                                  |
| ---------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sdk`                        | yes      | The initialized default `@notifee/react-native` export.                                                                                                                                                                                  |
| `platform`                   | yes      | React Native's `Platform.OS`. `"ios"` or `"android"` selects the operations declared; any other value throws.                                                                                                                            |
| `android.channel.id`         | Android  | Ignored on iOS. The default channel: created when the runtime starts, used by every notification that names no channel. Without it on Android `notifee()` throws `INVALID_CONFIGURATION`.                                                |
| `android.channel.name`       | Android  | The channel's user-visible name. Required with `id`.                                                                                                                                                                                     |
| `android.channel.importance` | No       | `"low"`, `"default"` (when left out) or `"high"`: the importance the channel is created with. Only `"high"` shows a heads-up banner. Android does not raise the importance of a channel that exists, so set it before the first install. |

## What it maps

| Chime                              | Notifee                                                                   | Notes                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `permissions.refresh()`            | `getNotificationSettings()`                                               | `-1` not-determined, `0` denied, `1` authorized, `2` provisional. `canAsk` below.     |
| `permissions.request(options)`     | `requestPermission(options)`                                              | iOS shows the system prompt. Android returns only denied or authorized.               |
| `permissions.openSettings()`       | `openNotificationSettings()`                                              | Android only. Notifee does nothing on iOS, so iOS does not declare it.                |
| `display(request)`                 | `displayNotification(notification)`                                       | The id is the minted reference. The wire envelope travels in `data.chime`.            |
| `schedule(request)`                | `createTriggerNotification(notification, { type: TIMESTAMP, timestamp })` | One-shot, best-effort, from `trigger: { at }`. No repeat and no alarm manager.        |
| `displayed.list()` / `dismiss()`   | `getDisplayedNotifications()` / `cancelDisplayedNotification(id)`         | Lists only references this runtime owns.                                              |
| `scheduled.list()` / `cancel()`    | `getTriggerNotifications()` / `cancelTriggerNotification(id)`             | Cancelling a scheduled notification never dismisses a displayed one, and the reverse. |
| `badge.refresh()` / `badge.set(n)` | `getBadgeCount()` / `setBadgeCount(n)`                                    | iOS only. Android does not declare badge operations.                                  |
| initial open                       | `getInitialNotification()`                                                | Read once after start. Becomes a `press` or an `action` interaction.                  |
| `received`                         | `onForegroundEvent`, `DELIVERED`                                          | Also `onBackgroundEvent`: to the background handler once one is registered.           |
| `press`, `action`, `dismiss`       | `PRESS`, `ACTION_PRESS` (with `input` for a reply), `DISMISSED`           | Other event types and events without a notification are ignored.                      |
| background handler                 | `onBackgroundEvent(handler)`                                              | Installed at `start()`. What it receives is told with `delivery: "background"`.       |

Display text maps to `title`, `body` and `subtitle`. On Android every notification gets Notifee's default press action, because Notifee reports a press only for a notification that has one. `ios.thread` becomes `threadId`, and `android.group` becomes `groupId`.

## Behavior and caveats

**Android needs a channel.** `notifee()` throws `INVALID_CONFIGURATION` on Android unless you pass `android.channel` (`{ id, name }`), so the mistake surfaces when the Chime is built and not at the first display. A request may name another channel with `android.channel` on the request; the adapter never creates that one, so create it yourself. Pass `importance: "high"` for a messaging channel, see [getting started](https://github.com/priemskiyyy/chime/blob/main/docs/getting-started.md#create-the-chime): the default importance showed no banner in an Expo run on an Android emulator, and Notifee itself was not run.

**iOS categories come from the schema.** Chime derives the category id `${namespace}.${type}` for every notification type that declares actions, and the adapter registers each one with Notifee when the runtime starts, with all of the type's actions in declaration order. Every iOS display of that type carries its category, so a notification always shows every action its type declares. A type without actions carries no category. Notifee replaces the whole category set, so the adapter calls it only when your schema declares at least one category, and then it replaces any category your application registered before. iOS reports dismissals only for notifications that carry a category.

**Replies.** The reply text arrives as `event.detail.input` on iOS and Android and reaches your consumer already validated by the action's input schema. Android shows `text.placeholder` and has no submit label, so `text.submit` applies to iOS only. On Android a text reply leaves the notification with a "sending" spinner until the app updates or removes it, see [replies on Android](https://github.com/priemskiyyy/chime/blob/main/docs/interactions.md#replies-on-android); that was seen with the Expo adapter and not run with Notifee.

**Action names.** An action named `default` is refused when the runtime starts: Notifee uses that id for pressing the notification body, and an initial open could not tell the two apart.

**One global background slot.** Notifee keeps a single `onBackgroundEvent` handler for the whole process, with no way to read or release it. Both `start()` and `registerBackgroundHandler()` install Chime's handler and replace whatever was installed, because on Android a press taken while the app process is alive but not resumed is routed to that slot and not to the foreground listener (the bridge posts the event before the activity launches). Until a background handler is registered, Chime admits such presses, dismissals and deliveries like foreground ones, so a press waits in the interaction queue; once one is registered, events go to it. Disposing the Chime cannot remove the handler: it stays but drops every event, and it resolves at once. Do not install another `onBackgroundEvent` handler after `start()`, or the last one to register wins and those presses are lost again. A launch from a closed app runs the handler in a fresh JavaScript runtime that has not started a Chime yet: register the background handler at the native entry point before React renders, which stays your job. A second running Chime on the same Notifee module is refused with `OWNERSHIP_CONFLICT`; a runtime disposed while it starts never takes the slot.

**Initial opens and live events.** An app launched from a notification can receive the same press from `getInitialNotification()` and from the foreground listener. Both carry the notification id as a heuristic occurrence, and Chime keeps one interaction, whichever arrives first. The match is on the notification id, not on a native identifier, so a deliberate second press of the same notification soon after an initial open is also dropped.

**Scheduling.** A schedule is a Notifee timestamp trigger built from `trigger: { at }`. Notifee refuses a time that has already passed. On Android, Notifee uses WorkManager unless an alarm manager is chosen, and the adapter never chooses one, so the system may deliver late. On iOS, Notifee truncates the time to whole seconds and builds a calendar trigger from it in the device's time zone when you schedule. By reading Notifee's iOS source, that trigger follows the device's time zone at delivery, so changing the time zone after scheduling can move the delivery. The adapter passes the absolute millisecond timestamp through unchanged.

**Lists.** Both lists come from Notifee and are reported as complete. Entries whose id is not a reference this runtime minted, including notifications other code displayed and entries Notifee returns without a notification, are skipped.

**Permission.** Android reports only denied or authorized, so Notifee never reads `not-determined` there; its alert and sound settings are `unknown` and its badge setting is `unsupported`. On iOS `canAsk` is `yes` while not-determined and `no` once denied or authorized, because iOS shows its prompt once, and `unknown` for provisional, because the SDK does not say whether it can be asked again. On Android it is `unknown` once there is an answer, since Notifee reports nothing about a further prompt. This is Apple's one-prompt rule as Firebase's adapter already maps it, read from the declarations and not run on a device.

The core fails `display` and `schedule` with `PERMISSION_REQUIRED` when a read made for that call says denied, see [the permission check](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#permission-check). On Android 13 and later that includes an app that was never asked: before its first prompt Notifee reads `denied` with `canAsk` `unknown`, so call `permissions.request()` first. This follows from Notifee's declaration that Android reports only `DENIED` or `AUTHORIZED`, and was not run on a device.

`permissions.openSettings()` exists on Android only. On iOS the adapter does not declare it and the call answers `UNSUPPORTED_OPERATION`: use React Native's `Linking.openSettings()`. After a denial on iOS, `permissions.request()` does not prompt again.

**Groups.** `android.group` sets Notifee's `groupId`. The adapter does not create a group summary notification.

**Evidence.** A display resolving means Notifee accepted it, not that anything is visible. Cancelling is not rolling back a delivery that already happened.

**Expo release builds on Android.** Expo SDK 58 shrinks release builds with R8. Notifee 9.1.8 brings WorkManager 2.8.0 with Room 2.2.5, whose rules let R8 remove the constructor of its database, and the app then crashes when it starts: `Failed to create an instance of class androidx.work.impl.WorkDatabase`. Debug builds do not show it. Keep the constructor, in Expo through `expo-build-properties`, otherwise in `android/app/proguard-rules.pro`:

```json
{
  "expo": {
    "plugins": [
      [
        "expo-build-properties",
        {
          "android": {
            "extraProguardRules": "-keep class * extends androidx.room.RoomDatabase { <init>(); }"
          }
        }
      ]
    ]
  }
}
```

## Tests

The adapter runs the Chime conformance suite, for iOS and Android and for the pair with a fake transport through `combine`, and its own tests against an in-process fake of the Notifee module. Its structural types are typechecked against `@notifee/react-native` 9.1.8. Where the mapping depends on behavior the declarations do not state, such as the iOS category replacement, the no-op settings call on iOS, the trigger conversion and entries without a notification, it follows Notifee's JavaScript and iOS native source as shipped in that package. That is reading, not running.

Ran:

- Conformance and adapter tests against the fake module, including every `Platform.OS` value passed as a plain string, the Android options on iOS, the missing Android channel at construction, and a press delivered through the background slot after only `start()`.
- Type checks against the pinned declarations, including negative checks for wrong inputs.
- Lint and formatting.
- By hand, not in CI, on 2027-01-01: the pair with Firebase on a Samsung Galaxy A14, see [the run](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md#run-on-a-galaxy-with-real-pushes).

Did not run:

- Any iOS or Android device or simulator, or the Notifee native modules. The Android 16 emulator run of 2026-10-02 used the Expo adapter, not this one, see [the verification page](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md#run-on-an-android-emulator).
- Permission prompts, channel creation, category and reply rendering, or action buttons.
- Trigger delivery timing, doze or battery restrictions, and time zone changes.
- A real cold launch from a notification, so initial/live duplication is unverified on a device.
- A press taken on a device while the app process is alive but not resumed. That the bridge routes it to the background slot comes from reading `NotifeeEventSubscriber.java` in the pinned package, not from a run.
- The headless background task, and coexistence with other notification delegates or with Firebase on a device.
- The Android native library, which ships as a binary: Android behavior comes from the JavaScript source and Notifee's documentation.

## License

[MIT](https://github.com/priemskiyyy/chime/blob/main/LICENSE)
