---
description: "Exactly what each Chime gate proves and does not prove, how each layer is tested, and the native evidence matrix: fake SDKs and pinned declarations, Expo runs on an Android emulator, an iOS simulator, an Android phone and an iPhone, and nothing sent through APNs or FCM."
---

# Verification matrix

This page says what each check proves, what it does not, and what native evidence exists. It carries no test counts: run the gates and read the output.

Every adapter is tested against an in-process fake of its SDK, and its types are checked against the real SDK's declarations. **None has been run against APNs or FCM, or against a provider's servers from this repository.** The Expo adapter was exercised once on an Android emulator, see [the run below](#run-on-an-android-emulator), once on an iOS simulator, see [the iOS run](#run-on-an-ios-simulator), and twice on an Android phone and an iPhone, see [the first run](#run-on-two-phones) and [the second](#run-on-two-phones-with-a-pulse); no other adapter has run on a device, an emulator or a simulator. A fake SDK test is not a device test, an emulator or a simulator run is not a physical device, a cancellation is not a rollback, and an accepted native call is not a visible notification. Every adapter stays experimental until an exact build, device and profile has recorded evidence.

## What each gate proves

| Gate               | Command                                                          | Proves                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Does not prove                                                                          |
| ------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Build              | `pnpm build`                                                     | Every package builds to ESM with declarations, from its entry points.                                                                                                                                                                                                                                                                                                                                                                                     | Anything about behavior.                                                                |
| Types              | `pnpm lint:typescript`                                           | The workspace compiles strictly on TypeScript 6 and 7, and the packages also without `exactOptionalPropertyTypes`, including every `*.contracts.ts`: the real pinned SDK assigns to each adapter's structural type, and a drifting shape fails to compile.                                                                                                                                                                                                | The SDK's runtime behavior, or an SDK version other than the pinned one.                |
| Lint               | `pnpm lint:eslint`                                               | Type-aware rules and the banned syntax hold. The core imports no framework, SDK or Node module, and an adapter imports its SDK only as a type.                                                                                                                                                                                                                                                                                                            | That the code is correct.                                                               |
| Lint probes        | `pnpm test:lint`                                                 | Each banned construct is rejected, and the accepted constructs pass, by the repository's real ESLint config.                                                                                                                                                                                                                                                                                                                                              | A rule nobody wrote a probe for.                                                        |
| Inferred `any`     | `pnpm test:any`                                                  | No name, written type or answer in the packages is an `any` that TypeScript inferred, apart from the ones the script lists with a reason.                                                                                                                                                                                                                                                                                                                 | Anything in a test, which hands Chime what its types forbid.                            |
| Formatting         | `pnpm lint:prettier`                                             | The files are formatted.                                                                                                                                                                                                                                                                                                                                                                                                                                  | Nothing else.                                                                           |
| Tests and coverage | `pnpm test:unit`, `pnpm test:coverage`                           | Behavior against the mock and the in-process fakes, with the coverage thresholds in `vitest.config.ts`. A small deterministic run of the [world fuzz](#the-world-fuzz) is part of it.                                                                                                                                                                                                                                                                     | Native behavior. Coverage says lines ran, not that they are right.                      |
| World fuzz         | `pnpm test:world`                                                | A fake world that changes permission, push token, badge, execution, clock and SDK answers between steps, and a random script of application calls: Chime agrees with the world at every call, over the number of scripts `WORLD_RUNS` sets in the `test:world` script.                                                                                                                                                                                    | Anything about a device or a real SDK, or a change the fake world cannot see.           |
| Attack             | `pnpm attack`                                                    | Every order of three steps from each beginning, every act inside of every callback, 100,000 random stories, long races of a launch press, a sign-out, a start and a token under Tear, and the planted mistakes. The nightly workflow runs it, and a small part runs on each push.                                                                                                                                                                         | Anything about a device or a real SDK. No run proves that nothing is left to find.      |
| Skills             | `pnpm lint:skills`, `pnpm test:evals`                            | The skills in `packages/core/skills` have the form that TanStack Intent wants, and their code compiles with the other snippets. The ticket in `evals` can be solved, and its application does not solve it already.                                                                                                                                                                                                                                       | That the skills help. The one round with agents did not show it, see `evals/README.md`. |
| Packed consumer    | `pnpm test:package`                                              | Each package is packed, passes publint, installs into a clean consumer without the native SDKs, imports, server-renders, runs a smoke test, typechecks, and its declarations check against the pinned SDK types. Every typecheck runs on TypeScript 5.8.3, 6.0.3 and 7.1.2, with and without `exactOptionalPropertyTypes`.                                                                                                                                | Bundlers other than the ones exercised, and any behavior on a device.                   |
| Release metadata   | `pnpm verify:release`                                            | License, repository directory, issues URL and a changelog entry per package, dated and matching the tag for a release. One version across the packages, and a core peer range in every dependent that the core's version satisfies.                                                                                                                                                                                                                       | That the release works.                                                                 |
| Mutation           | `pnpm test:mutation`                                             | A chosen set of protections (generation fence, expiry, scope invalidation, the transport's dropped interactions in a pair, uncertainty, cancellation, adapter capability agreement, the permission gate and its bound, a stale permission cache, a press held back while the shade covers the app, a badge write settled by an older read) fail their tests when removed. It plants each mistake only in what Vitest loads, and an assertion has to fail. | That every protection is covered.                                                       |
| Metro export       | `pnpm test:metro`                                                | The Expo example bundles with Metro against the shipped packages: the imports resolve.                                                                                                                                                                                                                                                                                                                                                                    | That anything ran. A bundle that exports says nothing about a notification.             |
| Documentation      | `pnpm lint:docs`, `build:docs`, `verify:docs`, `verify:snippets` | The site config typechecks and the site builds. Every relative link and anchor resolves, a package README links only by absolute URL or to its own anchors, and each page has a description. Every test the architecture page cites exists, the peer ranges, error codes, diagnostic codes and event names are documented, and prose carries no test counts or coverage figures. Every TypeScript fence compiles against the built packages.              | That a comment in a snippet matches what it would print, or that the prose is true.     |

`pnpm check` runs build, coverage, types, lint, probes, the inferred `any`, formatting, the snippets, the types of the docs and the release metadata. `pnpm check:release` adds the documentation site and its links, the packed consumer, mutation and the Metro export. Neither needs credentials or a device, and neither runs one. The long runs of `pnpm attack` are separate from both.

## How each layer is tested

| Layer         | How                                                                                                                                                                                                                                                                                                                                                          | What that does not cover                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Core          | Themed files over the mock: lifecycle, permission, registration, operations, interactions, background, observers, stale callbacks, reconciliation, recovery and configuration, a property test of lifecycle sequences, and the [world fuzz](#the-world-fuzz).                                                                                                | Real timers under load, any real SDK, and what a device does after a denial: the permission gate ran against the mock and the fake world only. |
| Types         | A consumer-facing `public.contracts.ts` and the type tests in `tests/types` pin how notification type, action and input narrow and what a sender, an adapter and the hooks accept, and a `*.contracts.ts` sits beside every adapter and the hooks.                                                                                                           | TypeScript versions other than the ones above.                                                                                                 |
| Adapters      | The conformance suite, tests against an in-process fake modeled on a named SDK version, and a typecheck-only contract against the real SDK.                                                                                                                                                                                                                  | Native modules, the OS, APNs, FCM and provider backends.                                                                                       |
| React hooks   | Real React in jsdom: passivity outside the provider, snapshots following changes, no listener left after unmount, Strict Mode acquiring nothing twice, and a server render with its hydration. They run on the React the lockfile pins and, in the `packages-test (react floor)` job, with the examples on one copy of React at the floor of the peer range. | React Native's renderer, a real device, and any React other than those two versions.                                                           |
| Packages      | The packed tarballs installed into a clean consumer without the native SDKs, imported, server-rendered and typechecked.                                                                                                                                                                                                                                      | Bundlers other than the ones checked.                                                                                                          |
| Documentation | Every TypeScript fence, except the few marked fragments, typechecked against the built packages, and the built site's links and anchors.                                                                                                                                                                                                                     | Whether a snippet's own comment matches its output.                                                                                            |
| Jest          | Jest 30 with `babel-jest` was tried once by hand against the packed tarballs, in a hoisted and in a pnpm install, with the `transformIgnorePatterns` in [application testing](testing.md#jest).                                                                                                                                                              | No gate runs it. `jest-expo`, React Native's preset and other Jest versions were not tried.                                                    |
| Examples      | Typechecked in the workspace and tested in jsdom, and the Expo example is bundled by Metro. Its simulated phone is built on `createMockAdapter`, so it exercises Chime and never an SDK.                                                                                                                                                                     | A real device, and any real SDK.                                                                                                               |

## Every adapter

| Adapter   | Conformance                                           | Fake modeled on                                          | Contract against the real SDK | Device run                        |
| --------- | ----------------------------------------------------- | -------------------------------------------------------- | ----------------------------- | --------------------------------- |
| Expo      | yes, iOS and Android with the native token service    | `expo-notifications` and `expo-task-manager`             | yes, with negative checks     | Android emulator only, see below  |
| Firebase  | yes, iOS and Android                                  | `@react-native-firebase/messaging`                       | yes, with negative checks     | by hand as a pair on a Galaxy A14 |
| Notifee   | yes, iOS and Android, alone and with a fake transport | `@notifee/react-native`                                  | yes, with negative checks     | by hand as a pair on a Galaxy A14 |
| OneSignal | yes, iOS                                              | `react-native-onesignal`, including bridge `null` values | yes, with negative checks     | by hand on a Galaxy A14           |

Each fake follows the SDK version pinned in the root `package.json`. Conformance runs the configurations in each row. It runs Expo without a task manager, so Expo's background task is covered by the adapter's own tests and not by the suite. In the tests Firebase and Notifee never run together: Firebase's pairing tests use a stub presenter, and Notifee's a fake transport. On a phone they did, see [the run](#run-on-a-galaxy-with-real-pushes).

## Native evidence

| Profile                           | Build and bundle evidence                                                                                                                                                                                                                                              | Device behavior                                                                                                                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Expo, iOS                         | Fake-SDK tests and contracts against the pinned declarations. The Metro export gate bundles the example. The Expo lab was built for the iOS simulator on 2026-09-29, and a Release build of the Relay example ran on an iOS 26.5 simulator (iPhone 17e) on 2026-10-02. | Exercised on a simulator, see [the run below](#run-on-an-ios-simulator), and on [an iPhone 12 Pro](#run-on-two-phones). Not run through APNs, or with a push token.                  |
| Expo, Android                     | Fake-SDK tests and contracts. Metro export. A Release build of the Relay example ran on an Android 16 emulator on 2026-10-02.                                                                                                                                          | Exercised on an emulator, see [the run below](#run-on-an-android-emulator), and on [a Samsung Galaxy A14](#run-on-two-phones). No push.                                              |
| Firebase 27.2.0 and Notifee 9.1.8 | Fake-SDK tests and contracts against the pinned declarations.                                                                                                                                                                                                          | [Real pushes on a Galaxy A14](#run-on-a-galaxy-with-real-pushes), by hand. No iPhone.                                                                                                |
| OneSignal 5.5.14                  | Fake-SDK tests and contracts against the pinned declarations.                                                                                                                                                                                                          | With 5.7.1 by hand on a Galaxy A14, with real pushes: [the adapter's README](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/onesignal/README.md#tests). No iPhone. |

Where a mapping follows an SDK's JavaScript or native source, such as Expo's token events, Notifee's category replacement or React Native Firebase's registration, the adapter README says so. That is reading, not running.

## Run on an Android emulator

Recorded on 2026-10-02, by one person on one emulator. It is evidence that the Expo adapter ran on an emulator, and nothing more: it does not move any adapter above "exercised on an emulator", and it says nothing about a physical device.

| Part       | What it was                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------ |
| Device     | Pixel_10 emulator, Android 16 (API 36.1), arm64                                                              |
| App        | the Relay example (`examples/expo`), a Release build                                                         |
| Adapter    | the real `expo()` over the real `expo-notifications` 57.0.21                                                 |
| Not set up | Firebase, so there was no push token and no FCM message; the lab ran with `push: { service: "native" }` only |

**Exercised and observed:**

- Display, and a 10 second schedule, with the app in the background: both reached the notification shade. Cancel and dismiss, and the delivered and scheduled lists, read back what the OS held.
- Presses with the process alive, and after `am kill`, where the press that launched the app was delivered to the consumer. A launch press logged one Timeline line where a live press logged two. The cause, reproduced afterwards against the typed mock, was that the example subscribed to events after `start()` had emitted the press; it now subscribes first, which a test covers and was not run on the emulator.
- An inline text reply reached the consumer. The notification stayed in the shade with an endless "sending" spinner afterwards, because Android needs the app to update or remove it, see [replies on Android](interactions.md#replies-on-android).
- A channel the person blocked: `display` answered `submitted` and nothing was shown, and Chime said nothing.
- The default channel importance (3 in `dumpsys`): a foreground notification showed in the shade only, never as a heads-up banner (`AUTO_CANCEL|SILENT`). The adapter had no importance option in that run. `android.channel.importance` was added afterwards, and a `"high"` channel alone did not bring the banner either: Expo marked what Chime presented in the foreground as silent. Since `@priemskiyyy/chime-expo` 0.1.1 it does not, and a Samsung Galaxy A14 with Android 15 shows the banner (`AUTO_CANCEL`, importance 4).
- Permission on a fresh install: Expo read `denied` with `canAsk` `yes`, not `not-determined`. `display` failed with `PERMISSION_REQUIRED`. `request()` showed the system dialog the first and the second time, and the third time showed none.
- Revoking notifications, with `pm revoke` and with the Settings toggle: the system killed the app each time (`ActivityManager: Killing ...: permissions revoked`, and `(adj 700): PermissionHelper` with the app in the background), so the app never saw the change and read `denied` at the next launch. Turning them on again while the app ran updated the permission card to Allowed without input.
- A reminder that fired while the app was in the background raised no `received` event, so the app's lists said 1 shown and 1 scheduled while the OS held 2 and 0, and dismissing from the stale list left the reminder.
- An alarm scheduled for 10 seconds survived `am kill`: a new process was started at the due time. `force-stop` removed it: relaunching before the due time restored the schedule, and after the due time the notification was lost. One schedule fired on time under Doze.

**On 2026-12-29, on a Pixel_10 emulator with Android 16**, in a Release build of the Relay example that hands its presses to a [Junction](https://github.com/priemskiyyy/junction):

- Two notifications were in the shade with the app in the background, and Android folded them into one group. A press on the folded group opened the app as its icon does (`act=android.intent.action.MAIN cat=[android.intent.category.LAUNCHER]` in the log). Both notifications were gone and no press reached the consumer, both times that it was tried. Unfolded, a press on each one arrived. See [folded groups](interactions.md#folded-groups-on-android).
- A reply was typed in the shade and the app dismissed the notification. No spinner was left, but the notification stayed in the shade with the text of the reply (`AUTO_CANCEL|LIFETIME_EXTENDED_BY_DIRECT_REPLY` in `dumpsys`).

**Not exercised:** any physical device, OEM battery managers, real FCM pushes (Firebase was not configured), Notifee, Firebase and OneSignal at all. iOS has [its own run](#run-on-an-ios-simulator). One schedule under Doze, one emulator image and one build do not make a timing guarantee.

## Run on an iOS simulator

Recorded on 2026-10-02, by one person on one simulator. It is evidence that the Expo adapter ran on an iOS simulator, and nothing more: it does not move any adapter above "exercised on a simulator", and it says nothing about a physical device, APNs or another iOS version. Pushes were handed to the simulated device with `xcrun simctl push`, which is not APNs.

| Part       | What it was                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| Device     | iPhone 17e simulator, iOS 26.5                                                                             |
| App        | the Relay example (`examples/expo`), a Release build                                                       |
| Adapter    | the real `expo()` over the real `expo-notifications` 57.0.21                                               |
| Not set up | APNs, so there was no push token and no APNs delivery; the lab ran with `push: { service: "native" }` only |

**Exercised and observed:**

- Permission on a fresh install: `not-determined` with `canAsk` `yes`. The first `request()` showed the system dialog, and Allow gave `authorized` with `canAsk` `no`.
- A `display` before the first prompt was accepted (`submitted`), the list of shown notifications counted it and `received` fired, and no banner was seen. After Allow, a `display` showed a banner while the app was open.
- Notifications switched off in Settings, then back to the app with no tap: the permission read `denied` once the app was in front, and `display` then failed with `PERMISSION_REQUIRED`. Switching them on again and returning read `authorized`. Two off and on cycles, the process survived each one and nothing crashed.
- A 10 second schedule with the app in the background fired at the due time, and a cancelled schedule did not fire.
- A raw push sent with `xcrun simctl push` and a Chime envelope: `chime` at the payload root beside `aps`, and `chime` inside a `body` object, were both found and decoded, with `received` in the foreground.
- The foreground policy set to `suppress`: a pushed message was received and the OS showed no banner.
- A push with `badge: 9` while the app was in the background: back in front, the badge card still read `0 unread` until `badge.refresh()` read 9. The Relay example now refreshes it when the app returns to the front, which was not run.
- A press with the app running reached the consumer, and so did the press that launched a killed app. The launch press logged one Timeline line where a live press logged two, because the Timeline subscribed after `start()` had emitted it, a cause reproduced against the typed mock and not on the simulator. The example now subscribes first, which a test covers and was not run on a simulator.
- An inline text reply to a pushed notification (category `relay.message`) reached the consumer. The OS cleared the notification when the Reply action ran. A push has a `null` `ref`, so the Relay example made no `displayed.dismiss` call; a reply to a notification the app displayed itself was not run.
- With `authorization denied` and `canAsk` `no`, the example's Ask button did nothing visible. It now offers Open Settings through `Linking.openSettings()`, which was not run.

**Not exercised:** any physical device, APNs, a push token and real APNs delivery, Alerts off with Sounds on, provisional authorization, Focus, the 64 pending notification limit, a changed device clock, `permissions.request()` awaited inside a consumer, a reply to a notification the app displayed itself, Notifee, Firebase and OneSignal. One simulator and one build do not make a timing guarantee.

## Run on two phones

Recorded on 2026-12-28 with Release builds of the Relay example over `expo-notifications` 57.0.21, on a Samsung Galaxy A14 with Android 15 and an iPhone 12 Pro with iOS 18.3. No push was sent to either: Firebase was not configured, and the iPhone build had no push entitlement.

**On both phones:**

- The first `request()` showed the system prompt. After a refusal the app read `denied`, with `canAsk` `yes` on Android, where a second prompt came, and `no` after the second refusal and on iOS after the first.
- Notifications switched on outside the app while it ran: it read `authorized`, and the process survived.
- A `display` was accepted and listed, and a scheduled reminder came after the process had ended.

**On the iPhone alone:** a press on that reminder started the app and reached the consumer.

**On the Galaxy alone:** a `display` while the app was `denied` failed with `PERMISSION_REQUIRED`. A press with the app in the background and one after the process was killed both reached the consumer, and the old press did not come back at the next launch. After a force stop a scheduled reminder never came, as Android does it. With the app open there was no heads-up banner, which `@priemskiyyy/chime-expo` 0.1.1 fixes: the same phone shows it.

**Not exercised:** a push, a reply, the badge, the `suppress` policy, OEM battery managers over days, and the other adapters. It is one phone of each system.

## Run on two phones, with a Pulse

Recorded on 2026-12-29 on the same two phones, a Samsung Galaxy A14 with Android 15 and an iPhone 12 Pro with iOS 18.3. The Relay example was built from the change that takes `execution` from a Pulse. Local notifications only.

**On both phones:**

- A press on a notification in the shade, or in Notification Centre, over the open app was handled at once, in the same process.
- A press with the app in the background was handled once, in the same process.
- A press after the process had been killed started the app and was handled once.

**On the Galaxy alone:**

- The Open button of a reminder in the shade was handled once. A reply typed in the shade over the open app reached the consumer, and the notification was gone afterwards.
- After a force stop and a start from the icon the old press did not come back.
- Notifications switched off with a long press in the shade, over the open app: Android ended the process (`reason=8 PERMISSION CHANGE` in its exit info). The next start read `denied`. So the permission that Chime reads when the shade closes finds nothing new there.
- Notifications switched on again in Settings, then back to the app: the same process read `authorized` without a tap.
- The badge: with one notification shown, `badge.set(1)` left it there and `badge.set(0)` removed it. A process that had written 2 was ended, and the next one read 0. Expo does both, see [the Expo README](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/expo/README.md#behavior), so the adapter has had no badge on Android since.

**On the iPhone alone:**

- For the press in Notification Centre, the Timeline said that the reminder arrived while the app was in front, and then one press.
- A press followed at once by the way to the Home screen, twice: both were handled, and nothing stayed in the queue. The app was probably in the background already, so this says nothing about a handler that begins while the app is `inactive` on its way there.
- A reply to a notification that the app had displayed itself, with a long press in Notification Centre while the process was alive in the background: it reached the consumer once, and nothing stayed in the queue.
- The badge: written up to 3, and the process ended. The next one knew no count until it read the badge, and then read 3. After `badge.set(0)` it read 0. Nobody looked at the icon itself.

**The same day, with the adapter that has no badge on Android**, in Release builds of the example:

- On the Galaxy the card "App icon badge" was gone and the other cards of the Try tab were there. **Display now** showed one notification.
- On the iPhone the badge read 1 after **Add one** and **Read it**, and 0 after **Clear** and **Read it**.

**The same day, seventy planned notifications and the foreground policy**, in Release builds of the example with a card of test buttons that is not in this repository:

- Seventy calls of `schedule`, one minute apart and the latest first. On both phones all 70 answered `submitted`. The Galaxy held 70. The iPhone held 64: the six latest were missing, although they had been planned first. On both, `scheduled.list()` gave as many as `expo-notifications` itself.
- `scheduled.cancel()` for every listed reference: 70 on the Galaxy and 64 on the iPhone, none failed, and the system then held none.
- A notification made with `expo-notifications` directly, with a Chime envelope in its data, while the app was open. Chime asks the policy about such a one, as it does for a push. With `suppress` it was received and the system did not list it, and with `present` the system listed it. On both phones this comes from the system's list: what the screen showed was not recorded.

**Not tried:** a system dialog that stays open on the iPhone, a handler that begins on the way to the background, a press from its lock screen, a press while a `Modal` is open, the reading of `pulse.state` itself, a push, provisional authorization, OEM battery managers over days, and the other adapters.

## Run on two phones, with Expo SDK 58

Recorded on 2026-12-30 on the same two phones. The Relay example was built from a copy in which Expo SDK 58.1.5, React Native 0.88.2 and `expo-notifications` 58.1.12 replace those of SDK 57, with a [Junction](https://github.com/priemskiyyy/junction) that takes the presses from Chime. Release builds, local notifications only.

**On both phones, each handled exactly once:**

- A press with the app in the background, in the same process.
- A press after the process had been killed, which started the app.
- A press on a reminder that was planned before the process was killed and came while there was none.
- A press while nobody was signed in. It waited, and was handled after the sign-in.
- A reply typed in the notification, with its text.

**On the Galaxy alone:** the first `request()` showed the system prompt, and the app read `authorized` after it. The button Open was handled once. Killed and opened again, the app handled nothing a second time.

**Not tried with SDK 58:** a push, a background task, and everything else that this page lists for SDK 57 only.

## Run on a Galaxy with real pushes

Recorded on 2027-01-01 on a Samsung Galaxy A14 with Android 15, in a Release build with Expo SDK 58, React Native 0.88.2, `@react-native-firebase/messaging` 27.2.0 and `@notifee/react-native` 9.1.8, joined with `combine`. The pushes were data-only messages with high priority, sent through FCM's HTTP v1 API with an envelope from `encodeEnvelope`. By hand, and the app is not in this repository.

| The app                | The push                                                                                        | A press on it                              |
| ---------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------ |
| In front               | `received` 0.13 seconds after FCM accepted it, then shown by the `foreground` policy            | reached the consumer once                  |
| In the background      | the background handler ran within 0.1 seconds, and `context.present` showed it                  | reached the consumer once                  |
| Its process was killed | Android started the process, the handler ran after 0.5 seconds, and `context.present` showed it | started the app, reached the consumer once |

- `push.register()` gave an `fcm-token` endpoint. One second later FCM answered 404 to a push to this new token, 17 seconds later it accepted one. A server that sends right after a registration should try again.
- A message with a `notification` payload, to the app in the background, was shown once, by Android. The background handler heard of it, `context.present` answered `UNSUPPORTED_OPERATION` and nothing was shown twice. A press on it opened the app and did not reach the consumer, as [the pair's page](adapters.md#send-data-only-messages-to-the-pair) says.
- The first build crashed when it started, because R8 had removed a constructor that Notifee's WorkManager needs. A keep rule in `proguard-rules.pro` repaired it, see [Notifee's README](https://github.com/priemskiyyy/chime/blob/main/packages/adapters/notifee/README.md).

Later the same day, on the same phone with `@priemskiyyy/chime-firebase` and `@priemskiyyy/chime-notifee` 0.2.3:

- **The permission dialog.** `permissions.request()` opened Android's own dialog. "Don't allow" resolved to `denied`, "Allow" to `authorized`. Before anyone was asked, Notifee read `denied` with `canAsk: "unknown"`, so an application that asks only at `not-determined` never asks on Android.
- **A changed token.** After `deleteToken()` and `getToken()` of Firebase, `push` held the new endpoint without another `register()`, and a push to it arrived.
- **Doze.** With the phone forced into deep idle, a data-only message with high priority reached the handler within about a second and was shown.
- **A force-stopped app.** It got nothing, and a push sent meanwhile did not arrive after the app was opened again either. That is Android's rule.

**Not exercised:** an iPhone and APNs, actions and replies.

## The world fuzz

`packages/core/src/world` is an automated test. It runs inside `pnpm test:unit` with a small deterministic default, and `pnpm test:world` runs it at scale. Its oracles come from a fake world, not from Chime's own model. The world owns the truth: the permission, the push token, the badge, whether the app is in front and usable, the clock, and whether each SDK call is answered, held or rejected. It changes that truth between steps, while a random script of application calls (commands, starts, disposals, deliveries, consumer and background registrations) runs against Chime.

Every expectation is derived from what the world held at the moment of the call. A `display` reaches the SDK if and only if the world's permission, read after the command was made, was not denied. With nothing outstanding, `permissions.get()`, `push.get()` and `badge.get()` equal the world's last answers. An interaction is handled once, never lost, and never while the world says the app is behind. After disposal nothing is called. A press that opened the app is asked for and handled once, a second Chime over the same SDK is refused, and a press never reaches the next person when the one it belongs to has signed out. A failure prints the seed and a minimal replay.

An oracle taken from Chime's own model could not have found the stale-permission bug, a gate that trusted an `authorized` snapshot, because the model agreed with the code. The world can: its gate oracle reports a decision that came from a cache older than the command, while the world's permission had moved, as `gate.stale-cache`, which is the shape of that bug. The mutation list now includes "Stale permission cache" for the same reason.

It proves nothing about real devices. It is a fake world over a fake SDK: a cache inside a native module is invisible to it, and a join with a read that was already in flight is reported as the documented behavior, not as a failure. Fake SDK tests are not device tests, and neither is this one.

## The device checklist

A maintainer runs this before a stable release, on real devices, and records the exact SDK, OS version, device and profile next to each result. Each step says what the code says should happen. **Only what an item says it observed has been run, with Expo, on the Android emulator or the iOS simulator described above.** The runs on two phones covered a part of it and did not follow it step by step. A result that differs is a bug in the code or in this page, and whichever is wrong gets corrected before the release. Turn on `diagnostics: { history: 50 }`, `onNativeError` and `execution: pulse.state` first.

### Permission and the gate

1. **Notifications revoked, Android and iOS.** Enable notifications and `display` once: `submitted`, and visible. Switch notifications off for the app in Settings. On Android 16 this cannot be watched from inside the app: the system kills the process when the permission is revoked, so expect the cold start after the revoke to read `denied` and `display` to fail with `PERMISSION_REQUIRED` with no `operation.submitted` in the diagnostics. Switch notifications on again while the app runs and expect the permission card to flip without input, so the re-read on resume matters for the grant direction. On iOS the process survives a revoke: background the app, switch notifications off, bring it to the front, and expect `denied` once the app is `active`. Both were observed with Expo, on the emulator and the simulator, see [the Android run](#run-on-an-android-emulator) and [the iOS run](#run-on-an-ios-simulator). Not run on a physical device.
2. **Android, only Chime's channel blocked.** With notifications on, block only the channel Chime created. `display`: expect `submitted` and nothing shown. Record that Chime said nothing. Observed on the Android emulator with Expo.
3. **iOS, Alerts off with Sounds on.** Leave Allow Notifications on, switch Alerts off and Sounds on. Read `permissions.get().settings`, then `display`: expect `submitted`. Record what the person gets: a sound, a list entry, nothing.
4. **Expo and Notifee on Android 13 or later, before the first prompt.** On a fresh install, read `permissions.get()` and `display`. Expo was observed on the emulator and the simulator, see the runs above. Notifee, not run: expect `denied` with `canAsk` `unknown`, and `PERMISSION_REQUIRED` for `display` and `schedule` until `permissions.request()` is called. Record whether Notifee reads `denied` before the first prompt, and what Expo reads on a physical device.
5. **iOS, `permissions.request()` awaited inside a consumer.** In a consumer handler, `await chime.permissions.request()`. Watch `pulse.state.get()` and `chime.interactions.get()` while the system dialog is up. Expect `foreground` with `unavailable`, the record to stay `handling`, and the handler to finish after the person answers. If it reads `background` instead, expect the record parked as `uncertain`. Record the states it takes.
6. **Android, the notification shade.** With the app in front, open the shade: expect `pulse.state.get()` to read `foreground` with `unavailable`. Press a notification of the app there, and expect the consumer to run at once. Then switch the notifications of the app off with a long press on one: expect the system to end the process, and the next start to read `denied`. Observed on a Galaxy A14 with Android 15, see [the run](#run-on-two-phones-with-a-pulse), except for the reading of `pulse.state`.

### State that outlives the JavaScript runtime

7. **A badge pushed while backgrounded, iOS.** Send an APNs push with a badge of 9 while the app is backgrounded, then bring it to the front. Expect `badge.get()` to show the old count with the old `checked.at`, and `badge.refresh()` to read 9. Observed on the iOS simulator with `xcrun simctl push`, not APNs, see the run; `checked.at` was not read. Not run through APNs or on a device.
8. **A token rotated while the app is dead.** Force-stop the app on Android, or kill it on iOS, rotate the token (`deleteToken` for Firebase), and relaunch. Expect no `registrationChanged` until `push.refresh()` runs, and then the new token and one `registrationChanged`.
9. **A press that survives a kill.** Press a notification, handle it, kill the app from the recents list and open it from the launcher. Does Expo's `getLastNotificationResponseAsync`, Firebase's `getInitialNotification` or Notifee's `getInitialNotification` return the old press? Record each, and whether `context.idempotency` is present.
10. **A Chime recreated after logout.** `dispose()` it, build a new Chime in the same process and start it. Does the launch press come back? Record it per adapter.

### Receipt, presses and actions

11. Foreground, background and terminated-app receipt, for a data-only push and for one with a `notification` block.
12. The press that launched the app against the same press arriving live, to see whether it is duplicated, and an Android action tap that reaches both the Expo task and the live listener. Expo on the Android emulator and on the iOS simulator: the press that launched the app reached the consumer. Whether it is duplicated against a live press was not compared, and the action tap on both listeners was not run.
13. Actions and replies, and what the OS shows: Android channels, iOS categories and the reply text. Expo reached the consumer with an inline reply on the emulator, on the simulator and on [two phones](#run-on-two-phones-with-a-pulse), see the runs. Not run: Notifee.
14. Permission denial, provisional and ephemeral states: what `canAsk` reads, and what `request()` does after a denial. Expo on the Android emulator: the third request after two denials showed no dialog. Expo on the iOS simulator: after Settings turned notifications off, the permission read `denied` with `canAsk` `no`, and a press on Ask for permission showed no dialog and changed nothing. Not run: provisional and ephemeral.
15. A local notification's echo, and a foreground original that Chime continues. Expo on the iOS simulator: with the foreground policy set to `suppress`, a pushed message was received and the OS showed no banner. Expo on [two phones](#run-on-two-phones-with-a-pulse): the same policy kept a notification from outside Chime off the system's list. Not run on a phone: a push.
16. Listing and cancelling owned notifications, and the same `id` displayed twice: does the second replace the first? Expo on [two phones](#run-on-two-phones-with-a-pulse): every planned notification was listed and cancelled. The same `id` twice was not run.
17. Native delegate and global-handler coexistence, including Firebase beside Notifee, and Android force-stop and iOS headless limits.
18. **Expo, a raw push with `push: { service: "native" }`.** On iOS, `xcrun simctl push <device> <bundle id> payload.json` with `chime` at the payload root beside `aps`, then again with `chime` inside a `body` object. On Android, an FCM data message with `data.chime`. Expect `received` with the decoded type each time, in the foreground and, when `background` is configured, from the task, and no `unrecognized`. Record what `content.data` and the trigger held. Both iOS shapes were found on the simulator, see the run. `content.data` and the trigger were not recorded, and the Android FCM message and the background task were not run.

### Scheduling and the clock

19. **Notifee on Android, schedule then force-stop.** `schedule` two minutes ahead, force-stop the app, and read `scheduled.list()` after relaunch. Does it fire? Repeat with the device idle in Doze. Expo on the emulator is in [the run](#run-on-an-android-emulator). Notifee was not run.
20. **The iOS pending limit.** Schedule more than 64 local notifications and read `scheduled.list()`. Which ones does the system keep? Expo on [an iPhone](#run-on-two-phones-with-a-pulse): the 64 soonest, also when the latest ones were planned first. Notifee was not run.
21. **The device clock.** Send a push whose `expires` is 30 minutes ahead, set the device clock forward one hour, and deliver it in the foreground, then in the background. Expect the foreground one suppressed, and the background one refused with `EXPIRED` on the `error` event and the handler not run. Set the clock back afterwards.

A provider upgrade reopens the affected mapping. Never mark an adapter verified because the conformance suite, a fake, the world fuzz or a simulator build passes.

## Run it yourself

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm check:release
```
