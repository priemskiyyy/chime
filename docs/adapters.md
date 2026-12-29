---
description: "Choose a Chime adapter: Expo Notifications, Firebase Cloud Messaging paired with Notifee, or OneSignal. Packages and peer ranges, what each one implements, and the notification SDKs considered and not built."
---

# Choose an adapter

An adapter translates one notification SDK into Chime's contract: what it can read, request, display and observe, and which native resources it owns. You pass in the SDK your application already set up, and the adapter never initializes, configures, logs in or closes it.

::: warning Experimental
Every adapter is tested against an in-process fake of its SDK. Only Expo has run on a device, one Android phone and one iPhone, and on an Android emulator and an iOS simulator, never with a push through APNs or FCM. Each adapter's README says what its tests ran and did not run, and the [verification matrix](verification.md) holds the evidence.
:::

## Packages and peers

Every package is ESM only and has no side effects on import. The core has no runtime dependencies, and every other package names only peers.

| Package                        | What it is                                                                                | Peer dependencies                                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `@priemskiyyy/chime`           | The runtime, with the `./protocol`, `./mock` and `./testing` entry points                 | `vitest` `>=4 <6`, optional, for `./testing` only                                                           |
| `@priemskiyyy/chime-react`     | Provider and hooks: status, permission, push registration, the queue and its consumer     | the core, `react` `>=19.2.0 <20`                                                                            |
| `@priemskiyyy/chime-expo`      | An Expo application: push registration, permission, local display, scheduling and actions | the core, `expo-notifications` `>=57.0.0 <58`, and `expo-task-manager` `>=57.0.0 <58` for background work   |
| `@priemskiyyy/chime-firebase`  | FCM registration and delivery. It carries messages and does not display them              | the core, `@react-native-firebase/app` `>=26.4.0 <27` and `@react-native-firebase/messaging` `>=26.4.0 <27` |
| `@priemskiyyy/chime-notifee`   | Local presentation, channels, actions and replies. Alone, or paired with Firebase         | the core, `@notifee/react-native` `>=9.1.0 <10`                                                             |
| `@priemskiyyy/chime-onesignal` | Managed push: permission, subscription discovery and click actions                        | the core, `react-native-onesignal` `>=5.5.0 <6`                                                             |

The core is a peer of every other package, at `>=0.2.0 <0.3`, so an application has exactly one copy of it. The SDKs are optional peers: installing `@priemskiyyy/chime-notifee` never brings in OneSignal. An adapter's `sdk` option is typed structurally, naming only the members the adapter calls, so an SDK upgrade that changes one fails the adapter's type check instead of a user's device. Creating an adapter calls nothing; Chime reads the SDK when it starts.

All four adapters target iOS and Android and take `platform: Platform.OS`, so one call builds the adapter on both. Their factories are named after the SDK: `expo`, `firebase`, `notifee`, `oneSignal`. On the web or desktop they throw `INVALID_CONFIGURATION` as soon as the factory is called, which at module scope is when the bundle loads: choose the adapter by platform and use the mock from `@priemskiyyy/chime/mock` there, see [the web](getting-started.md#on-the-web).

## What each one implements

An operation an adapter does not implement is absent from `chime.operations` and answers `UNSUPPORTED_OPERATION`. Nothing is a stub that reports success.

| Operation                                          | Expo                     | Firebase        | Notifee      | OneSignal     | Firebase with Notifee |
| -------------------------------------------------- | ------------------------ | --------------- | ------------ | ------------- | --------------------- |
| `permission.read`                                  | yes                      | yes             | yes          | yes           | yes, Notifee's        |
| `permission.request`                               | yes                      | iOS only        | yes          | yes           | yes, Notifee's        |
| `settings.open`                                    | no                       | no              | Android only | no            | Android only          |
| `push.register`, `push.refresh`                    | yes                      | yes             | no           | yes           | yes, Firebase's       |
| `display`, `schedule`                              | yes                      | no              | yes          | no            | yes, Notifee's        |
| displayed and scheduled lists, `dismiss`, `cancel` | yes                      | no              | yes          | no            | yes, Notifee's        |
| `badge.read`, `badge.set`                          | iOS only                 | no              | iOS only     | no            | iOS only              |
| `background`                                       | with `expo-task-manager` | yes             | yes          | no            | both, when declared   |
| Foreground actions                                 | yes                      | no              | yes          | click actions | yes                   |
| Background actions                                 | Android, with a task     | no              | yes          | no            | yes                   |
| Text input actions                                 | yes                      | no              | yes          | no            | yes                   |
| The press that launched the app                    | yes                      | yes, alone only | yes          | no            | yes, Notifee's        |

Scheduling is one-shot at an absolute time, and the platform decides when it delivers. A schema action the adapter cannot carry makes `new Chime` throw `INVALID_CONFIGURATION`, with a message that names the adapter, the notification type, the action and the fix, so a mismatch shows up in development: any action on Firebase alone, a background or text action on OneSignal, and a background action on Expo without a task manager or on iOS.

### What `canAsk` reads

`permissions.get().canAsk` says whether `request()` can still show the system prompt. Each adapter reads its SDK differently, and `unknown` means the SDK does not say. Test `canAsk === "yes"` and treat the rest as unknown.

| Adapter   | iOS                                                                                                                                               | Android                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Expo      | `no` once authorized, `unknown` for provisional and ephemeral, otherwise Expo's `canAskAgain`: `yes` before the first answer, `no` after a denial | `no` once authorized, otherwise Expo's `canAskAgain`: `yes` while the system can still show the dialog, `no` once it will not |
| Firebase  | `yes` while not determined, `no` once denied or authorized, `unknown` for provisional and ephemeral                                               | always `unknown`                                                                                                              |
| Notifee   | `yes` while not determined, `no` once denied or authorized, `unknown` for provisional                                                             | `unknown`: Android reports only `denied` or `authorized`                                                                      |
| OneSignal | `yes` or `no` from `canRequestPermission()`                                                                                                       | `yes` or `no` from `canRequestPermission()`                                                                                   |

On Android 13 and later Notifee and Expo read `denied` before the first prompt, so `display` and `schedule` fail with `PERMISSION_REQUIRED` until `permissions.request()` has been called, see [the permission check](api.md#permission-check). Expo reads `canAsk` `yes` in that state and Notifee reads `unknown`.

## Expo

Push registration, permission, local display, scheduling, the iOS badge, actions and optional background work, all in `expo-notifications`. The [Expo README](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/expo/README.md) has the options, the full mapping and what it cannot do. It reads the envelope from every place the SDK exposes a push, including a raw APNs payload on iOS, see [the wire protocol](protocol.md#encode-on-the-sender).

## Firebase with Notifee

Firebase delivers and registers; Notifee displays and owns every press. `combine({ transport, presenter })`, whose argument is a `CombineOptions`, joins them into one adapter, and is the only way to use two:

```ts
import notifeeSdk from "@notifee/react-native";
import { Chime, combine } from "@priemskiyyy/chime";
import { firebase } from "@priemskiyyy/chime-firebase";
import { notifee } from "@priemskiyyy/chime-notifee";
import * as Messaging from "@react-native-firebase/messaging";
import { Platform } from "react-native";

export const chime = new Chime({
  adapter: combine({
    transport: firebase({
      sdk: Messaging,
      messaging: Messaging.getMessaging(),
      platform: Platform.OS,
    }),
    presenter: notifee({
      sdk: notifeeSdk,
      platform: Platform.OS,
      android: {
        channel: { id: "messages", name: "Messages", importance: "high" },
      },
    }),
  }),
  schema,
});
```

React Native Firebase 26 has no default export, so `firebase()` takes the module namespace as `sdk` and the instance `Messaging.getMessaging()` as `messaging`. Notifee's SDK is the default export of `@notifee/react-native`; import it under another name such as `notifeeSdk`, because the factory is also called `notifee`. Both adapters take `Platform.OS` as it is, and `android.channel` is required on Android. Its `importance` is `"low"`, `"default"` (when left out) or `"high"` on both Expo and Notifee, and `"high"` is what makes a banner, see [getting started](getting-started.md#create-the-chime).

`combine` throws `INVALID_CONFIGURATION` when the transport does not declare `push.register` or the presenter does not declare `display`. That is why `firebase` in both seats and `notifee` in both seats throw at `combine`: Firebase cannot display and Notifee cannot register. It does not compare the two otherwise. An adapter that declares both, such as `expo`, passes `combine` twice, and the pair then fails at `start()` with `OWNERSHIP_CONFLICT`, because both claim the same SDK object. In the pair:

- The transport owns registration, the presenter owns display, scheduling, lists and the badge, and the presenter owns permission when it can read it. Firebase on Android cannot request permission, and Notifee can, so the pair can.
- `combine` drops every press, action and dismissal the transport reports and reads the press that launched the app from the presenter only. Firebase still installs its `onNotificationOpenedApp` listener, but nothing it reports as a press reaches the queue, and Notifee is the only source of presses. A tap on a notification that the system showed itself is therefore lost, see [below](#send-data-only-messages-to-the-pair).
- `chime.native` is `{ transport, presenter }`, the two SDK handles you passed.
- The pair's id is `<transport id>+<presenter id>`, and every reference Chime mints or recognizes carries it. A notification scheduled while Notifee ran alone is not recognized once you pair it, and the other way round. Decide the composition before you ship scheduled notifications.
- A Firebase message without a `notification` payload is data-only: the app brings the text and Notifee displays it, see [the data-only recipe](recipes.md#show-a-data-only-push). A message with a `notification` payload is shown or not by the system, Chime delegates it rather than create a second alert, and a tap on it can be lost.

### Send data-only messages to the pair

When a message has a `notification` payload and the app is not in front, the system shows it, and neither Chime nor Notifee has a part in that. In the pair, a tap on such a notification does this:

| Platform | A tap on a notification that the system showed                                                                                                                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android  | The app opens and Chime hears nothing: no interaction in the queue, no event. Only Firebase knows of the tap, and the pair drops what Firebase reports as a press.                                                                        |
| iOS      | It depends on which SDK installed its notification center delegate last. When it is Firebase, Notifee hears of the tap as well and it arrives. When it is Notifee, it passes the tap on to Firebase, says nothing itself, and it is lost. |

So send messages without a `notification` payload to an application that pairs the two, and let Notifee display them: every tap is then one that Notifee knows. An application whose sender cannot do without that payload uses Firebase alone, or Expo.

The pair does not take the tap from Firebase, because the same tap could then be handled twice. On Android Firebase reads the press that launched the app from the intent of the activity, and can answer it once more when the system starts the app again with that intent. On iOS both SDKs can report one tap, each under an id of its own. All of this was read in the sources of React Native Firebase 26.4 and Notifee 9.1, and none of it was run.

Both SDKs keep one global background slot, so do not install another handler over Chime's. Notifee's slot is taken at `start()` and Firebase's when you call `registerBackgroundHandler()`; registering at the entry point for a launch from a closed app stays your job. The READMEs have the options and the full tables: [Firebase](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/firebase/README.md) and [Notifee](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/notifee/README.md). Neither the pair nor either adapter alone has run on a device, see the [verification matrix](verification.md).

## OneSignal

OneSignal runs the push service and the subscription; Chime observes and controls how a foreground notification is shown. It has no local presentation, scheduling, list, badge or background path, and it cannot read the press that launched the app, so start Chime early. The sender puts the envelope in the additional data under `chime`, see the [wire protocol](protocol.md). The [OneSignal README](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/onesignal/README.md) has the full table.

## Considered and not built

No further adapter is planned until the four above have device evidence: the public contract is still settling, and an adapter you cannot run is a claim you cannot make. These providers were reviewed against their primary documentation on 2026-09-29. They are recommendations, not implemented support.

| Candidate                               | Decision and reason                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Airship                                 | Add when an application already uses Airship. Its receipt, response and token events could support a combined profile, but foreground control and native ownership need separate investigation. [Airship notification events](https://www.airship.com/docs/developer/sdk-integration/react-native/push-notifications/handling-notification-events/) |
| Braze                                   | Add for a concrete Braze host. Its React Native API leaves action, category and custom-presentation configuration to native code, so the adapter must expose a narrower profile. [Braze customization](https://www.braze.com/docs/developer_guide/push_notifications/customization)                                                                 |
| Huawei HMS Push                         | Investigate when Huawei Push Kit is a target. Huawei maintains a separate React Native Push plugin; its token and native lifecycle need a distinct profile and device evidence. [HMS plugins](https://github.com/HMS-Core/hms-react-native-plugin)                                                                                                  |
| Amazon SNS                              | Keep as a backend recipe. SNS sends through services such as APNs and FCM; an app using those existing receivers does not need another Chime device adapter. [SNS mobile push](https://docs.aws.amazon.com/sns/latest/dg/sns-mobile-application-as-subscriber.html)                                                                                 |
| Legacy `react-native-push-notification` | Do not add a new adapter: its repository was archived on January 14, 2025. [Repository status](https://github.com/zo0r/react-native-push-notification)                                                                                                                                                                                              |

Web push would need a separate service-worker and platform contract, and the adapter contract targets iOS and Android only. See [writing an adapter](writing-an-adapter.md) for what a new one must provide.
