---
title: Chime
titleTemplate: Typed notification lifecycles for React Native
description: "Chime declares your notifications once and owns permission, push registration, presentation and foreground interactions over Expo, Firebase with Notifee, or OneSignal, with honest outcomes."
---

# Chime

**Typed, provider-independent notification lifecycles for React Native and TypeScript.**

Chime owns what surrounds the notification SDK call: whether the user allowed notifications, whether the device has a push address, what was submitted for display, and which tap on which notification your application handles next. Expo Notifications, Firebase with Notifee, or OneSignal does the native work. Chime makes it typed, ordered and honest about what it knows.

[Get started](getting-started.md) · [Choose an adapter](adapters.md) · [API and lifecycle](api.md) · [GitHub](https://github.com/priemskiyyy/chime)

```sh
pnpm add @priemskiyyy/chime @priemskiyyy/chime-expo @priemskiyyy/chime-react
```

## The problem

Calling `Notifications.scheduleNotificationAsync` is one line. The cases around it are not: a permission that is denied while a push token exists, an OS prompt that resolves after the screen is gone, a tap that cold-starts the app before its navigation is ready, a native call that timed out after the OS may have accepted it, and two libraries that both want the same native handler. Chime owns those cases, so application code asks one question at a time and reads typed state.

## Four guarantees

1. **Separate facts stay separate.** Permission, push registration and presentation are three snapshots with their own freshness. A token can exist while permission is denied, a granted permission is not a token, and a failed refresh never turns into a denial.
2. **A native call is never more than it proved.** Operations answer `submitted`, `failed` or `unknown`. Submitted means the SDK accepted the request, never that anything is visible. An unknown outcome blocks conflicting commands for that notification until the SDK answers, and nothing retries or rolls back on its own.
3. **One consumer, one attempt.** Foreground presses and actions wait in a bounded in-memory queue until exactly one consumer is ready. A timeout or a removal aborts the attempt and parks it as uncertain, and a session that ends takes its presses with it.
4. **Cold until you say so.** Constructing a Chime, subscribing and rendering hooks do no native work. `start()` and `registerBackgroundHandler()` acquire, each native resource has one owner, and `dispose()` is terminal.

## What Chime is not

Chime is not a push sender or a server: it ships the typed envelope a sender and the app agree on, and your backend sends it through APNs, FCM, Expo or OneSignal. It does not navigate, so a press is handed to your router. It is not analytics, a durable queue or an account system: interactions live in memory, and Chime never signs anyone in, opts anyone in or binds a token to a user. It never initializes, configures or closes an SDK, and it does not claim a notification was visible, delivered or still scheduled.

The adapters are [experimental](verification.md): they are tested against fake SDKs, and only the Expo adapter has been exercised, on an Android emulator, an iOS simulator, one Android phone and one iPhone, never with a push through APNs or FCM.

## Where to go next

- [Getting started](getting-started.md) installs Chime and builds a working setup, with or without a device.
- [Choose an adapter](adapters.md) compares Expo, Firebase with Notifee and OneSignal.
- [React](react.md) covers the provider and the hooks.
- [Interactions](interactions.md) covers the consumer, the queue and background work.
- [Recipes](recipes.md) and [troubleshooting](troubleshooting.md) cover the common cases and the common surprises.
- [Application testing](testing.md) drives the mock without a device.
- [API and lifecycle](api.md) is the reference, and the [wire protocol](protocol.md) is the contract between your sender and the app.
- [Verification](verification.md) says what each check proves and what has run on a device.
