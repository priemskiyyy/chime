# @priemskiyyy/chime-onesignal

OneSignal's React Native SDK as [Chime](https://github.com/priemskiyyy/chime/tree/main/packages/core)'s managed-push adapter: notification permission, the subscription ID and native push token with their rotation, original foreground notification control, and click actions. You pass in the `OneSignal` export your application initialized, so this package imports no SDK.

## Installation

```sh
pnpm add @priemskiyyy/chime @priemskiyyy/chime-onesignal react-native-onesignal
```

## Create a Chime

```ts
import { Chime } from "@priemskiyyy/chime";
import { oneSignal } from "@priemskiyyy/chime-onesignal";
import { Platform } from "react-native";
import { OneSignal } from "react-native-onesignal";
import { z } from "zod";

OneSignal.initialize(ONESIGNAL_APP_ID);

export const chime = new Chime({
  adapter: oneSignal({ sdk: OneSignal, platform: Platform.OS }),
  schema: { message: z.string() },
  foreground: () => ({ action: "present" }),
});

chime.start();

export const enableNotifications = async () => {
  await chime.permissions.request();
  await chime.push.register();
};
```

Do not `await` `start()` at module scope, see [the lifecycle](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#lifecycle). Call `push.refresh()` at every launch after the first registration, because a token that rotated while the app was not running raises no event.

`chime.push.get().endpoints` are `OneSignalEndpoint`s, and a received or interaction event's `native` is OneSignal's `OSNotification`. A sender puts a Chime envelope in `additionalData.chime` as a JSON string, see the [wire protocol](https://github.com/priemskiyyy/chime/blob/main/docs/protocol.md).

## Options

| Option     | Type            | Description                                                                                                                                                                                                                                                                                                                       |
| ---------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sdk`      | `OneSignalLike` | The initialized `OneSignal` export. Chime calls only `Notifications.addEventListener`, `removeEventListener`, `getPermissionAsync`, `requestPermission`, `canRequestPermission` and `permissionNative`, and `User.pushSubscription.addEventListener`, `removeEventListener`, `getIdAsync`, `getTokenAsync` and `getOptedInAsync`. |
| `platform` | `PlatformOS`    | React Native's `Platform.OS`, passed as is. It decides how permission is read. `windows`, `web` and `macos` throw `INVALID_CONFIGURATION` at construction, so use the mock from `@priemskiyyy/chime/mock` there.                                                                                                                  |

## What it maps

| Chime                                      | OneSignal                                                                                                                                                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `permissions.refresh()` on iOS             | `permissionNative()`: 0 is `not-determined`, 1 `denied`, 2 `authorized`, 3 `provisional`, 4 `ephemeral`, any other code `unknown`. `canAsk` is `yes` when `canRequestPermission()` is true and `no` when it is false. |
| `permissions.refresh()` on Android         | `getPermissionAsync()` true is `authorized`. Otherwise `not-determined` while `canRequestPermission()` is true, and `denied` after. `canAsk` follows `canRequestPermission()` here too.                               |
| `permissions.openSettings()`               | Not declared: OneSignal has no call for it, so it answers `UNSUPPORTED_OPERATION`. Use React Native's `Linking.openSettings()`.                                                                                       |
| permission `settings`                      | Always `unknown`: OneSignal reports one grant, not alert, sound and badge.                                                                                                                                            |
| `permissions.request()`                    | `requestPermission(false)`, then the permission is read again. `provisional: true` and any of `alert`, `sound` or `badge` set to `false` fail with `UNSUPPORTED_OPERATION` instead of being ignored.                  |
| `push.register()` and `push.refresh()`     | `getIdAsync()`, `getTokenAsync()` and `getOptedInAsync()`, read together. An ID is a `subscription-id` endpoint and a token a `native-token` endpoint. A missing or empty one is left out.                            |
| `subscription`                             | `opted-in` when `getOptedInAsync()` is true, `opted-out` otherwise. An opted-out device keeps its endpoints: opting out is not unregistering.                                                                         |
| token rotation                             | The `User.pushSubscription` `change` listener replaces the registration with `current`. A rotation that arrives during a read wins over that read.                                                                    |
| foreground policy `present`                | `preventDefault()`, then `notification.display()` on OneSignal's own object.                                                                                                                                          |
| foreground policy `suppress`               | `preventDefault()` and no display.                                                                                                                                                                                    |
| foreground policy `delegate`, other pushes | Neither is called: OneSignal's default applies. So it does for a notification without a string `additionalData.chime`.                                                                                                |
| a click                                    | A press when `result.actionId` is absent, empty or `null`, otherwise an action with that ID. An ID the schema does not declare is reported as `invalid`, never consumed.                                              |
| `native` of an event                       | OneSignal's `OSNotification`. Title, body and subtitle are read as content only when they are strings, so a bridge `null` is no title.                                                                                |

## Behavior and caveats

- **Chime owns no OneSignal lifecycle.** It never calls `initialize`, `login`, `logout`, `optIn`, `optOut` or a consent method. Disposal removes the three listeners it added and nothing else: it does not opt out, unregister the device or clear notifications.
- **No local presentation.** `display`, `schedule`, listing, cancellation, badges and a headless background path are not operations of this adapter, so each fails with `UNSUPPORTED_OPERATION`. A schema action that needs background execution or text input makes `new Chime` throw `INVALID_CONFIGURATION`, naming the adapter, the notification type and the action.
- **Foreground control is synchronous.** OneSignal honors `preventDefault()` only while the listener runs, so the policy must answer at once. A policy that returns a promise is treated as `suppress`, and its answer never shows the notification later. If the policy disposes the runtime, OneSignal's default applies.
- **A failed `display()` is reported.** The adapter calls `preventDefault()` first, so a `display()` that throws leaves it unknown whether the notification showed. It catches the throw and emits an `error` event with code `NATIVE_REJECTION`, operation `onesignal.foreground.display` and outcome `unknown`, instead of letting it escape into OneSignal's dispatcher.
- **Interaction identity is heuristic.** The OneSignal notification ID is the only occurrence evidence, and a notification can be tapped more than once, so Chime never claims a tap is delivered exactly once.
- **No initial notification.** The adapter has no getter for the tap that launched the app. It sees a tap only through the `click` listener, after `start()`, so start Chime early in bootstrap.
- **One owner.** A second runtime on the same `OneSignal` export fails with `OWNERSHIP_CONFLICT` until the first is disposed.
- **Provisional authorization is not requested.** OneSignal has a separate call for it, and Chime does not make it.

## Tests

- **Ran**: the adapter through a real Chime against an in-process fake of the `OneSignal` export, typed from react-native-onesignal 5.5.14's declarations, including the `null` titles and action IDs its Android bridge source can produce; the conformance suite; type contracts against 5.5.14's declarations, with negative checks.
- **Ran by hand, not in CI**: react-native-onesignal 5.7.1 in an Expo release build on a Samsung Galaxy A14 against OneSignal's servers, on 2026-12-31. Permission read `not-determined`, then `authorized` once it was granted. The first `push.register()` came before OneSignal had made a subscription, so it had no endpoint and read `opted-out`; the `subscription-id` arrived by itself within 8 seconds, as `opted-in`. `optOut()` and `optIn()` reached Chime, and after `dispose()` its snapshot stayed.
- **Ran by hand, not in CI, with real pushes**: the same build on the same Galaxy, with FCM configured at OneSignal, on 2027-01-01. Registration gave a `subscription-id` and a `native-token`. `present` showed a push that arrived in front and `suppress` did not show one. A press reached the consumer once in each case: on a push from the background, and on one that arrived after the process was killed, where the press started the app's JavaScript. A button whose ID is an action of the schema arrived as that action, and one with an unknown ID as `invalid` with `INVALID_ACTION`.
- **Did not run**: APNs and any iPhone, whose native bridge has no source in the package, and the permission dialog itself. What an iPhone shows, reports for a button and tells of a launching tap is decided by OneSignal and iOS.

## License

[MIT](https://github.com/priemskiyyy/chime/blob/main/LICENSE)
