# Changelog

## @priemskiyyy/chime 0.2.3 - 2026-12-31

- Data of another JavaScript realm is data. A test in Jest runs in a realm of its own, so what `await response.json()` and `structuredClone()` give there comes from another one. `display`, `schedule` and `encodeEnvelope` refused it with `INVALID_PAYLOAD`. A finished app is hardly affected, because it has one realm. A Date and a class instance are refused as before.

## @priemskiyyy/chime-expo 0.2.3 - 2026-12-31

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-firebase 0.2.3 - 2026-12-31

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-notifee 0.2.3 - 2026-12-31

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-onesignal 0.2.3 - 2026-12-31

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-react 0.2.3 - 2026-12-31

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-firebase 0.2.2 - 2026-12-30

- It takes version 27 of `@react-native-firebase/app` and `@react-native-firebase/messaging` too. That one asks for more of the application: Android from API 24, Kotlin 2.4.0 or newer, and Firebase from the Swift Package Manager on iOS. With version 26 nothing changes.

## @priemskiyyy/chime 0.2.2 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-expo 0.2.2 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-notifee 0.2.2 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-onesignal 0.2.2 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-react 0.2.2 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime 0.2.1 - 2026-12-30

- The mock gives each delivery an id that no other mock gives. It counted from 1 in every mock, so an application that stores its presses, as with the persisted inbox of [Junction](https://github.com/priemskiyyy/junction), dropped the presses of the next launch as repeated ones. The SDK adapters were never affected.

## @priemskiyyy/chime-expo 0.2.1 - 2026-12-30

- It takes `expo-notifications` and `expo-task-manager` of Expo SDK 58 too. One thing is different there on Android, and it comes from Expo: in a data message, a field that you name `dataString` yourself is ignored. Put the envelope at `chime`, or in the JSON of `body`.
- On Android, a data message without the fields `chime` and `body`, such as one of another service, no longer makes the background task throw a `TypeError`. It reaches Chime as an event without an envelope, as on iOS.

## @priemskiyyy/chime-firebase 0.2.1 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-notifee 0.2.1 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-onesignal 0.2.1 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-react 0.2.1 - 2026-12-30

- No change of its own. It has the version of the others.

## @priemskiyyy/chime 0.2.0 - 2026-12-30

- **Breaking.** The `execution` option takes `{ phase, interaction }`, which is the `state` of a [Pulse](https://github.com/priemskiyyy/pulse), and `appState` and `AppStateLike` are gone. Chime does not depend on Pulse. To change over, install `@priemskiyyy/pulse`, start one before the Chime and pass its state:

  ```ts
  const pulse = new Pulse({
    adapter: reactNative({ appState: AppState, platform: Platform.OS }),
  });

  pulse.start();

  const chime = new Chime({ adapter, schema, execution: pulse.state });
  ```

  A source of your own says `phase: "background"` where it said `runtime: "headless"` or `visibility: "background"`, and `phase: "foreground"` with `interaction: "unavailable"` where it said `visibility: "inactive"`. Without TypeScript, the old shape is taken without an error, and a press in the background is then handled at once. The `foreground` policy and the `received` event carry the new shape as well.

- **Breaking.** A press that comes while the app is `inactive` on iOS, under a system dialog or Control Center, no longer waits until the app is active. Only the background holds one back. A system dialog and the notification shade of Android read the same, and a press must not wait for the shade.
- **Breaking.** `received` says in `delivery`, `"foreground"` or `"background"`, which callback of the SDK reported the notification. Before, a background delivery had `execution.runtime: "headless"`, which hid what the application read at that moment.
- On Android the permission is now also read again when the notification shade closes. The shape says the same of the shade as of a system dialog on iOS, where that read is needed: another library can have asked for the permission there. For the shade it is one read more and nothing else. On a Galaxy A14 with Android 15 the process ended when notifications were switched off in the shade, and the next start read `denied`.
- The press that opened the app is also found when the application state becomes known only after `start()`.

## @priemskiyyy/chime-expo 0.2.0 - 2026-12-30

- **Breaking.** There is no badge on Android any more: `badge.set()` and `badge.refresh()` answer `UNSUPPORTED_OPERATION`, and `badge.get().status` is `unsupported`. `expo-notifications` clears a badge there by removing every notification that the app shows, so `badge.set(0)` deleted what the person had not read yet. It also keeps the count only in the memory of the process, so a new one read 0. Both were seen on a Galaxy A14 with Android 15. iOS is as before. To change over, offer the badge only when `chime.operations.includes("badge.set")`, and take notifications away with `displayed.dismiss()`.
- Requires `@priemskiyyy/chime` 0.2.

## @priemskiyyy/chime-firebase 0.2.0 - 2026-12-30

- Requires `@priemskiyyy/chime` 0.2. It has no other change.

## @priemskiyyy/chime-notifee 0.2.0 - 2026-12-30

- Requires `@priemskiyyy/chime` 0.2. It has no other change.

## @priemskiyyy/chime-onesignal 0.2.0 - 2026-12-30

- Requires `@priemskiyyy/chime` 0.2. It has no other change.

## @priemskiyyy/chime-react 0.2.0 - 2026-12-30

- Requires `@priemskiyyy/chime` 0.2. It has no other change.

## @priemskiyyy/chime-expo 0.1.1 - 2026-12-29

- Android shows a heads-up banner while the app is open, when the channel has `importance: "high"`. Before, a notification that Chime presented in the foreground went into the shade without a banner on every channel: Chime told Expo to play no sound, Expo then marks the notification as silent, and Android shows no banner for a silent one. The channel now decides about the sound, so a channel with the default importance is heard in the foreground, as it is in the background. iOS is as before. Seen on a Samsung Galaxy A14 with Android 15.

## @priemskiyyy/chime-firebase 0.1.1 - 2026-12-29

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-notifee 0.1.1 - 2026-12-29

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-onesignal 0.1.1 - 2026-12-29

- No change of its own. It has the version of the others.

## @priemskiyyy/chime 0.1.1 - 2026-12-29

- No change of its own. It has the version of the others.

## @priemskiyyy/chime-react 0.1.1 - 2026-12-29

- No change of its own. It has the version of the others.

## @priemskiyyy/chime 0.1.0 - 2026-12-28

- First release. Declare notifications once as a typed schema, and one `Chime` owns permission, push registration, display, scheduling, the badge and the foreground interaction queue over one adapter.
- Construction is passive. `start()` and `registerBackgroundHandler()` acquire the adapter, `dispose()` is terminal, and a command made while `start()` is in flight waits for it inside its own deadline. `chime.status.get()` is `{ state, error }`.
- Permission and push registration are separate snapshots, unions on `status`, and a failed read never becomes a denial. `canAsk` says whether `request()` can still prompt, and `permissions.openSettings()` resolves `{ status: "submitted" }` or a failure.
- `display`, `schedule` and the notifications the core presents fail with `PERMISSION_REQUIRED`, without calling the SDK, when a fresh read made for that call says `denied`. Only a denial blocks.
- Commands answer `submitted`, `failed` or `unknown`. After an unknown outcome, commands for that notification or badge answer `OUTCOME_UNKNOWN` until the SDK answers late, and nothing retries or rolls back. `schedule` takes `trigger: { at }` in epoch milliseconds.
- Foreground presses and actions reach one consumer from a bounded in-memory queue, with `registration.update({ ready, scope })`, retry and discard. A synchronous `foreground` policy presents, suppresses or delegates an arriving notification, and background handlers run headless work.
- `onNativeError` hands the raw SDK error to the application for development logging. Every failure is a `ChimeError` with a `code`, an `operation` and an `outcome`, and an SDK's own text never reaches one.
- `./protocol` encodes and decodes the wire envelope, `./mock` is `createMockAdapter`, and `./testing` is the adapter conformance suite. Adapters are built with `createNotificationAdapter`, or paired with `combine`.

## @priemskiyyy/chime-react 0.1.0 - 2026-12-28

- First release. `ChimeProvider` and hooks for status, permission, push registration, interactions, the badge and events, typed by the Chime you register with a `Register` declaration. `ChimeProvider` accepts a Chime over any adapter that has the registered schema, so a component mounts over the mock.
- `useNotificationConsumer(handler, { ready, scope })` registers the interaction consumer, once under Strict Mode. Nothing else starts, requests or consumes anything. `RegisteredEvents` and `RegisteredInteraction` type a handler written outside a hook.
- Requires `@priemskiyyy/chime` 0.1 and React 19.2.

## @priemskiyyy/chime-expo 0.1.0 - 2026-12-28

- First release. `expo` adapts the `expo-notifications` module you inject, and `expo-task-manager` for background work: permission, push registration, display, scheduling, the badge, actions with text input and interactions.
- A push is recognized wherever `expo-notifications` exposes the envelope, including the raw APNs payload on iOS and the FCM data map on Android. Read from the SDK's source and types, not run on a device.
- `android.channel.importance` is `"low"`, `"default"` (when left out) or `"high"`, and only `"high"` shows a heads-up banner.
- Requires `@priemskiyyy/chime` 0.1 and Expo SDK 57. Tested against a faked SDK, and exercised through the Relay example once on an Android emulator and once on an iOS simulator, not on a physical device.

## @priemskiyyy/chime-firebase 0.1.0 - 2026-12-28

- First release. `firebase` adapts the modular `@react-native-firebase/messaging` exports you inject: push registration, permission (requested on iOS only), messages, presses and the background handler. It carries messages and does not display them; pair it with Notifee through `combine`.
- Requires `@priemskiyyy/chime` 0.1 and React Native Firebase 26.4. Tested against a faked SDK, not on a device.

## @priemskiyyy/chime-notifee 0.1.0 - 2026-12-28

- First release. `notifee` adapts the `@notifee/react-native` module you inject: display, scheduling, owned lists, actions with text input, presses and the iOS badge. On Android it needs `android.channel`, and `notifee()` throws `INVALID_CONFIGURATION` without it. `android.channel.importance` is `"low"`, `"default"` (when left out) or `"high"`, and only `"high"` shows a heads-up banner.
- Requires `@priemskiyyy/chime` 0.1 and Notifee 9.1. Tested against a faked SDK, not on a device.

## @priemskiyyy/chime-onesignal 0.1.0 - 2026-12-28

- First release. `oneSignal` adapts the initialized `react-native-onesignal` export you inject: permission, subscription discovery that keeps a user's opt-out, foreground control of the original notification and click actions.
- Requires `@priemskiyyy/chime` 0.1 and react-native-onesignal 5.5. Tested against a faked SDK, not on a device.
