# @priemskiyyy/chime-firebase

Firebase Cloud Messaging through React Native Firebase as a [Chime](https://github.com/priemskiyyy/chime/tree/main/packages/core) push transport. You inject the modular `@react-native-firebase/messaging` exports and the `Messaging` instance your application already initialized, so this package imports no SDK. It registers the device for push, reads permission, receives messages and runs the background handler. Used alone it also captures notification presses. Paired with a local presenter such as Notifee through `combine`, the presenter owns display and presses.

## Installation

```sh
pnpm add @priemskiyyy/chime @priemskiyyy/chime-firebase @react-native-firebase/app @react-native-firebase/messaging
```

React Native Firebase needs its native modules: a development build or a bare app, never Expo Go.

## Create a Chime

```ts
import { Chime } from "@priemskiyyy/chime";
import { firebase } from "@priemskiyyy/chime-firebase";
import * as Messaging from "@react-native-firebase/messaging";
import { Platform } from "react-native";
import { z } from "zod";

export const chime = new Chime({
  adapter: firebase({
    sdk: Messaging,
    messaging: Messaging.getMessaging(),
    platform: Platform.OS,
  }),
  schema: {
    message: z.object({ conversation: z.object({ id: z.string() }) }),
  },
});

chime.start();

export const enableNotifications = async () => {
  await chime.permissions.request(); // iOS only, see Android below
  await chime.push.register();

  return chime.push.get().endpoints; // [{ provider: "firebase", kind: "fcm-token", value }]
};
```

Do not `await` `start()` at module scope, see [the lifecycle](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#lifecycle). Call `push.refresh()` at every launch after the first registration, because a token that rotated while the app was not running raises no event.

`chime.native` is `{ sdk, messaging }` once started, and `received` and `interaction` events carry the SDK's own `RemoteMessage` as `native`.

## Pair it with Notifee

Firebase delivers and registers, Notifee displays and owns presses, actions and local notification lists. `combine({ transport, presenter })` joins them, see [Firebase with Notifee](https://github.com/priemskiyyy/chime/blob/main/docs/adapters.md#firebase-with-notifee) for the setup and the rules of the pair. In the pair Firebase still installs its `onNotificationOpenedApp` listener, but `combine` drops every press, action and dismissal a transport reports and takes the press that launched the app from the presenter alone, so `getInitialNotification` is never read.

A tap on a notification that the system showed itself, one with a `notification` payload that arrived while the app was not in front, is known to Firebase only and does not reach a consumer of the pair on Android, and not always on iOS. Send data-only messages to the pair, see [why](https://github.com/priemskiyyy/chime/blob/main/docs/adapters.md#send-data-only-messages-to-the-pair).

## Options

| Option      | Required | Meaning                                                                                                                                                                                                                          |
| ----------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sdk`       | yes      | The modular messaging API, passed as its namespace: `import * as Messaging from "@react-native-firebase/messaging"`. It is typed `FirebaseLike<TMessaging>`.                                                                     |
| `messaging` | yes      | The `Messaging` instance `Messaging.getMessaging()` answers. Chime claims it, so a second Chime over the same instance is refused until the first is disposed.                                                                   |
| `platform`  | yes      | React Native's `Platform.OS`, passed as it is. `"windows"`, `"macos"` and `"web"` throw `INVALID_CONFIGURATION` at construction: use the mock from `@priemskiyyy/chime/mock` there. Android never declares `permission.request`. |

Exports: `firebase`, and the types `FirebaseAdapterOptions`, `FirebaseEndpoint` and `FirebaseLike`.

## What it maps

| Chime                | Firebase                                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `permission.read`    | `hasPermission(messaging)`: -1 is `not-determined`, 0 `denied`, 1 `authorized`, 2 `provisional`, 3 `ephemeral`                                                    |
| `permission.request` | iOS only: `requestPermission(messaging, { alert, badge, sound, provisional })`, answered with the same mapping                                                    |
| `push.register`      | iOS: `registerDeviceForRemoteMessages` unless `isDeviceRegisteredForRemoteMessages` is already true, then `getToken`. Android: `getToken`                         |
| `push.refresh`       | `getToken`                                                                                                                                                        |
| token rotation       | `onTokenRefresh` replaces the endpoint                                                                                                                            |
| `received`           | `onMessage`, the foreground                                                                                                                                       |
| press                | `onNotificationOpenedApp` and `getInitialNotification`; in a pair `combine` drops them and only the presenter's presses count, see [above](#pair-it-with-notifee) |
| `background`         | `setBackgroundMessageHandler`, installed when you call `registerBackgroundHandler`                                                                                |
| endpoint             | `{ provider: "firebase", kind: "fcm-token", value }`; an empty token is no endpoint. It is never an APNs token or a user identifier                               |

Permission details: the SDK reports no per-setting state, so `settings` is `unknown` for alert, sound and badge. On iOS `canAsk` is `yes` while not determined, `no` once denied or authorized, and `unknown` for provisional and ephemeral, because the SDK does not say whether iOS prompts again from them. On Android `canAsk` is always `unknown`. The adapter declares no settings call, so `permissions.openSettings()` answers `UNSUPPORTED_OPERATION`.

A message becomes an observation like this:

| Chime observation | RemoteMessage                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| payload           | `data.chime` when it is a string. Anything else is no envelope                                 |
| content           | `notification.title` and `notification.body`, when present                                     |
| occurrence        | `messageId` with `native` confidence; no `messageId` means no occurrence                       |
| presentation      | no `notification`: `application-controlled`. A `notification`: `provider-managed-uncontrolled` |
| ref               | `null`: a remote message owns no local notification reference                                  |
| expires           | `null`: `ttl` and `sentTime` are not read                                                      |

## Behavior and caveats

- Construction is cold. `start()` subscribes to messages, rotation and presses (a pair drops the presses). Nothing prompts, registers or reads a token until you call `permissions.request()` or `push.register()`. Disposing removes every listener. It never deletes the token, unregisters the device, leaves a topic or removes a notification.
- Android cannot request permission through this transport. The SDK's `requestPermission` is a no-op there that resolves as authorized, so the adapter does not declare `permission.request` on Android and `permissions.request()` answers `UNSUPPORTED_OPERATION`. Use a presenter that can prompt, such as Notifee. Android `hasPermission` only reports whether notifications are enabled, so before the first prompt on newer Android versions it may read as `denied`.
- Data-only messages get their text from your code. A message without a `notification` payload is `application-controlled`: nothing has shown it, and it carries no text of its own. Paired with Notifee, the `foreground` policy answers `{ action: "present", content: { title, body } }` and the background handler calls `context.present({ title, body })`; Notifee displays it. Without a non-empty `title` or `body` Chime refuses with `INVALID_PAYLOAD` and shows nothing. The sender puts the envelope string in `data.chime` and sends no `notification` block, see the [recipe](https://github.com/priemskiyyy/chime/blob/main/docs/recipes.md#show-a-data-only-push). Firebase alone cannot display. A message with a `notification` payload is shown or not by the system, never by Chime, so Chime delegates it and does not create a second alert. Send data-only messages when the application should decide whether to present. In the foreground FCM does not show notification messages on Android, and React Native Firebase shows them on iOS only if `messaging_ios_foreground_presentation_options` in `firebase.json` says so. iOS also builds a `notification` for a message that carries only a badge or a sound, and the adapter treats that as the provider's too.
- Register background work at the application's entry point, before React renders, so a message that wakes a terminated app finds a handler:

  ```ts
  // index.js, before AppRegistry.registerComponent
  import { chime } from "./src/chime";

  chime.registerBackgroundHandler(async (event) => {
    if (event.kind === "received") {
      await sync(event.notification.data.conversation.id);
    }
  });
  ```

  The SDK keeps one global background handler and cannot remove it. Registering replaces any handler you set yourself, and after disposal the retained handler answers nothing. Do not install a competing handler over it.

- A press and a receipt use `messageId` as native occurrence evidence, so a repeat of the same id within a day in one Chime is dropped, and an initial press and the same live press count once.
- On Android the SDK reads the press that launched the app from the current activity, and answers nothing while there is none. A message can start your JavaScript before anybody opens the app, and no listener hears of the press that then does. Pass the [`execution` option](https://github.com/priemskiyyy/chime/blob/main/docs/interactions.md#execution), and Chime reads it once more when the app is first in front. Without it, such a press is lost. This follows from the Android source of the pinned version and was not run on a device.
- `register()` and `refresh()` each run one at a time, which matters on iOS: the SDK rejects an overlapping `registerDeviceForRemoteMessages` with `messaging/registration-superseded`. A rotation that arrives while a token is being fetched wins over the older answer.
- `hasPermission` and `requestPermission` are deprecated in the SDK in favor of other permission libraries. The adapter still uses them because the iOS prompt and the status live there, and it will follow the SDK when they are removed.
- Not wrapped: topics, `deleteToken`, `sendMessage`, APNs token functions, the notification-settings handler, delivery metrics and auto-init. Call them through `chime.native` and Chime will not route or order them.

## Ran / Did not run

Ran, from the repository root:

- `pnpm exec vitest run --project firebase --coverage`: the package's tests pass, covering every statement and branch of this package's source against an in-process fake of the modular API (`src/fakeFirebase.fixture.ts`). Lifecycle, registration, permission, interaction, background, pairing and observation tests live beside the code, and `src/conformance.test.ts` runs core's `testNotificationAdapter` for iOS and Android. A lifecycle test pins that `windows`, `macos` and `web` throw `INVALID_CONFIGURATION` naming firebase. The repository-wide coverage gate cannot pass from a one-project run.
- `pnpm --filter @priemskiyyy/chime-firebase lint:typescript`: `src/firebase.contracts.ts` assigns the real `@react-native-firebase/messaging` 27.2.0 namespace and instance to the adapter's structural types, pins the fake's members to the real module's, reads `chime.native` and the `received` event's `native` with their real types, accepts `Platform.OS` as typed, and refuses a missing instance, a missing platform, a platform that is not one of its values, an object that is not the messaging module and a subscription that answers no unsubscribe.
- `eslint` and `prettier --check` on this package.
- The SDK declarations and native sources in `node_modules` were read for the mappings above. They are reading, not a run.

Ran by hand, not in CI, on 2027-01-01: the pair with Notifee on a Samsung Galaxy A14 with real FCM pushes, to an open app, to one in the background and to one whose process was gone, and a press on each, see [the run](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md#run-on-a-galaxy-with-real-pushes).

Did not run:

- Any iPhone or simulator, and APNs.
- This adapter without Notifee on a device, a token rotation, a force-stopped app and Doze.
- The packed consumer, mutation and Metro bundle checks of the repository's release gate.
- The behavior of FCM and APNs described in the caveats beyond what the SDK declarations and sources state.

## License

[MIT](https://github.com/priemskiyyy/chime/blob/main/LICENSE)
