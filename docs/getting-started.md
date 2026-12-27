---
description: "Install Chime, declare a notification, connect Expo Notifications, ask for permission, register for push, display a notification and handle a press, in React Native and without a device."
---

# Getting started

## Install

```sh
npm install @priemskiyyy/chime @priemskiyyy/chime-expo @priemskiyyy/chime-react zod
pnpm add @priemskiyyy/chime @priemskiyyy/chime-expo @priemskiyyy/chime-react zod
npx expo install expo-notifications
```

Use either of the first two lines, and `npx expo install` for the Expo packages, so they match your SDK. Every package is ESM only, has no side effects on import and ships its own types. The core has no runtime dependencies. The other adapters, and the peer range of each package, are in [choose an adapter](adapters.md#packages-and-peers). Chime is 0.x, so a breaking change may land in a minor version. Jest cannot load an ESM only package as it is until it transforms the Chime packages, see [application testing](testing.md#jest). The examples in these docs use Vitest.

## Create the Chime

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
    push: { service: "expo", project: { id: EAS_PROJECT_ID } },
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

declare module "@priemskiyyy/chime-react" {
  interface Register {
    chime: typeof chime;
  }
}
```

- The keys of `schema` are the notification names. A plain validator is a notification without actions, and `notification({ schema, actions })` adds the buttons the user can press. The notification type, the action and its reply `input` narrow together in the code that handles them. Validators follow [Standard Schema](https://standardschema.dev), such as Zod, Valibot or ArkType, and must be synchronous with JSON input.
- `expo()` takes the `expo-notifications` module your application already set up, and `Platform.OS`, so one call builds the adapter on iOS and Android. `android` is read on Android and ignored on iOS. `importance: "high"` is why a message appears as a banner: with the default importance Android shows a foreground notification in the notification shade only, never as a heads-up banner, and it does not let an app raise the importance of a channel that exists, so choose it before the first install. Any other platform throws `INVALID_CONFIGURATION` when `expo()` is called, see [the web](#on-the-web).
- `push.service` is `"expo"` for an Expo push token of your EAS project, or `"native"` for the APNs token on iOS and the FCM token on Android. `EAS_PROJECT_ID` is that project's id, a UUID that `eas init` writes to `extra.eas.projectId` in `app.json`.
- Creating a Chime is cheap and does nothing native, so it is safe at module scope. The `Register` declaration types every React hook by this schema and adapter.
- Write the schema inline, as above, or keep its literals when you hoist it into a `const` of its own: wrap each entry that has actions in `notification()`, or end the object with `satisfies NotificationSchema`. A plain hoisted object widens `execution` to `string`, and TypeScript refuses it at `new Chime`.

## On the web

`expo()` throws `INVALID_CONFIGURATION` when it is called with `web`, and a module-level `expo({...})` is called when the bundle loads. Choose the adapter by platform instead, so the web bundle never evaluates the call and runs on the mock:

```ts
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expo } from "@priemskiyyy/chime-expo";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { z } from "zod";

const schema = { message: z.object({ conversationId: z.string() }) };
const mock = createMockAdapter({ schema });

export const chime = new Chime({
  adapter:
    Platform.OS === "web"
      ? mock.adapter
      : expo({
          sdk: Notifications,
          platform: Platform.OS,
          push: { service: "native" },
          android: {
            channel: { id: "messages", name: "Messages", importance: "high" },
          },
        }),
  schema,
});
```

The mock is a test double: on the web it shows your screens, not a notification. The same pattern fits the other adapters, which throw for the same platforms.

## First native setup

The SDKs are yours, so Chime configures none of this. For Expo, once per app, in a development build and not in Expo Go:

- **Config plugin.** Add `"plugins": ["expo-notifications"]` to `app.json`. The plugin of `expo-notifications` 57.0.21 sets the iOS `aps-environment` entitlement to `development`, or to `production` with `["expo-notifications", { "mode": "production" }]` (read from its source).
- **iOS.** A push token needs the Push Notifications capability and APNs credentials for the build. The entitlement above is the part the plugin writes; whether your provisioning profile and credentials carry the rest was not verified here.
- **Android FCM.** Point `android.googleServicesFile` in `app.json` at the `google-services.json` of your Firebase project. Expo's config types say that key enables FCM in the app. A missing file shows up as `NATIVE_REJECTION` on `push.register()`, see [seeing the raw SDK error](api.md#seeing-the-raw-sdk-error).
- **Android 13 and later.** `expo-notifications` declares `POST_NOTIFICATIONS` in its manifest, and the person grants it at runtime, so the first `permissions.request()` is the prompt, see [the permission check](api.md#permission-check).
- **Development build.** In Expo Go, `expo-notifications` 57.0.21 throws on Android when a push token is requested, and warns on iOS (read from its source). Firebase, Notifee and OneSignal need the native setup their own SDK documents.

## Start, ask, register

```ts
export const boot = () => {
  chime.start().then((startup) => {
    if (startup.status === "failed") {
      console.warn(startup.error.code);
    }
  });
};

export const enableNotifications = async () => {
  const permission = await chime.permissions.request();

  if (permission.authorization === "denied") {
    return;
  }

  const push = await chime.push.register();

  for (const endpoint of push.endpoints) {
    await bindDevice(endpoint, session.key);
  }
};
```

`start()` acquires the adapter and begins a permission read. It never prompts and never registers for push. `permissions.request()` is the only call that prompts, and `push.register()` acquires the device's address, so call both from a user action, never at boot. Only a known denial skips the registration: `provisional` delivers quietly and is worth a token. At every later launch, call `push.refresh()` once the person has enabled notifications, because a token that rotated while your app was not running raises no event, and the first successful read emits `registrationChanged`, see [binding a device](recipes.md#bind-a-device-to-an-account).

Call `boot` from your entry file or an effect, and do not `await` it at module scope: Metro does not run a top-level `await`. A command made while `start()` is in flight waits for it, so an unawaited start is safe, see [the lifecycle](api.md#lifecycle). Keep the promise as above, because a failed start is reported there. Permission and registration are separate: a token can exist while permission is denied, and an `unknown` first read is not a denial.

## Show a notification

```ts
export const showMessage = async () => {
  const result = await chime.display({
    id: "conversation-1",
    type: "message",
    data: { conversationId: "1" },
    content: { title: "New message", body: "Ada: lunch?" },
  });

  if (
    result.status === "failed" &&
    result.error.code === "PERMISSION_REQUIRED"
  ) {
    console.warn("Notifications are off for this app");

    return;
  }

  if (result.status === "failed") {
    console.warn(result.error.code);
  }
};
```

`data` is typed by the schema, so `data: { conversationId: 1 }` does not compile. `id` is the logical identity: Chime derives the native reference from the namespace, the adapter and this id, and runs commands for one id one at a time. The notification shows every action its type declares. `display` resolves `submitted`, `failed` or `unknown`, and `submitted` means the SDK accepted the request, never that anything is visible. `PERMISSION_REQUIRED` means the permission read `denied` and the SDK was never called, see [the permission check](api.md#permission-check). Displaying the same `id` again replaces the notification that is showing under it. `schedule` takes the same request plus `trigger: { at }`, see [local commands](api.md#local-commands).

A returned `failed` is easy to ignore, so while you build, log what the runtime records around your calls:

```ts
if (__DEV__) {
  chime.diagnostics.on(console.log);
}
```

Each entry is a redacted code such as `operation.submitted`, `operation.unknown`, `presentation.failed` or `adapter.ready-failed`, see [diagnostics](api.md#diagnostics). A `display` that was refused before it reached the SDK is only in its returned result, so keep the `result.status` check above.

## Handle a press

A press on a notification or one of its buttons is an interaction, and exactly one consumer handles it. In React, `useNotificationConsumer` registers it from a component near your navigation:

```tsx
import { Pressable, Text } from "react-native";
import {
  ChimeProvider,
  useChime,
  useNotificationConsumer,
  useNotificationPermission,
} from "@priemskiyyy/chime-react";

const Replies = () => {
  useNotificationConsumer(async (interaction) => {
    if (interaction.type === "message" && interaction.action === "reply") {
      await sendReply(interaction.data.conversationId, interaction.input);
    }
  });

  return null;
};

const Settings = () => {
  const chime = useChime();
  const permission = useNotificationPermission();

  return (
    <Pressable onPress={() => chime.permissions.request()}>
      <Text>{permission.authorization}</Text>
    </Pressable>
  );
};

export const Root = () => (
  <ChimeProvider chime={chime}>
    <Replies />
    <Settings />
  </ChimeProvider>
);
```

The provider and the value hooks only observe: mounting starts nothing, asks for nothing and registers nothing. Start the Chime where the application boots. Without React, `chime.interactions.consume(handler, { ready, scope })` takes the same handler. Pass `ready: false` until navigation is mounted and the session is hydrated, and a new `scope` string for each signed-in session: leaving it drops what waited for that person, see [interactions](interactions.md#the-consumer). Interactions live in memory: a killed process loses what was waiting.

`chime.events.on` observes what arrives, typed by your schema, and never consumes anything:

```ts
chime.events.on("received", ({ notification, origin }) => {
  console.log(notification.type, origin);
});
```

A push that arrives while the app is open goes through the `foreground` policy. The default is `delegate`, which on Expo shows nothing, so answer `present` to show it, see [foreground presentation](api.md#foreground-presentation). Your own `display` never goes through the policy.

```ts
import { Chime } from "@priemskiyyy/chime";

export const showsInTheForeground = new Chime({
  adapter,
  schema,
  foreground: () => ({ action: "present" }),
});
```

## Before you ship

- **The SDKs are yours.** An adapter never imports its SDK at runtime. You install, initialize and configure it, and pass it in. Push credentials, entitlements, Firebase files, OneSignal's app id, extra notification channels, config plugins and native linking belong to your application and its build. Use a development build or a bare app: Expo Go does not establish production notification behavior, and React Native Firebase and Notifee need their native modules.
- **Test on a device.** Nothing in this repository has run on a physical device, and only Expo has run on an Android emulator and an iOS simulator, see the [verification matrix](verification.md) and its [device checklist](verification.md#the-device-checklist).
- **Know the limits.** Interactions live in memory, and the press that launched the app can reappear after a Chime is recreated, see [what this does not guarantee](interactions.md#what-this-does-not-guarantee). A notification's `expires` is compared with the device's clock. A channel the person blocks after `start()` still answers `submitted`, see [the permission check](api.md#permission-check).
- **Runtime.** The packages target ES2022 and load in React Native with Hermes, in a browser-like test runner and in Node. They use `AbortController` and `setTimeout`, and avoid `AbortSignal.timeout`, `AbortSignal.any` and `throwIfAborted`, which not every React Native runtime has. The repository itself builds with Node 22.18 or newer.

## Without a device

The mock is a fake SDK for tests and for trying the API. See [application testing](testing.md) for everything it can simulate.

```ts
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { z } from "zod";

const schema = { reminder: z.object({ taskId: z.string() }) };
const mock = createMockAdapter({ schema });
const chime = new Chime({ adapter: mock.adapter, schema });

await chime.start();
await chime.display({
  id: "task-1",
  type: "reminder",
  data: { taskId: "1" },
  content: { title: "Water the plants" },
});

mock.submissions[0]?.content;
// { title: "Water the plants" }

chime.dispose();
```

Relay, in `examples/expo`, is a small messaging app built on Chime. On the web and in its tests it runs on a simulated phone, Chime's mock with an operating system around it that shows permission prompts, banners, tokens and a badge. On a device it runs the real `expo()` adapter. Build the packages first, then start it:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter example-expo web
```

`pnpm --filter example-expo ios` and `pnpm --filter example-expo android` start a development build. A push token needs a physical device and your provider's credentials. The [example's README](https://github.com/priemskiyyy/chime/blob/main/examples/expo/README.md) walks through the app, and the [verification matrix](verification.md) says what a simulated phone does and does not prove.
