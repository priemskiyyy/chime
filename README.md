# Chime

**Typed, provider-independent notification lifecycles for React Native and TypeScript.**

Declare your notifications once, and Chime owns what surrounds the SDK call: permission, push registration, native presentation, and the interactions a user starts from a notification. Configuration decides whether Expo Notifications, Firebase with Notifee, or OneSignal sits underneath.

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

chime.start().then((startup) => {
  if (startup.status === "failed") {
    console.warn(startup.error.code);
  }
});
```

```ts
export const enableNotifications = async () => {
  await chime.permissions.request();
  await chime.push.register();
  await chime.display({
    id: "conversation-1",
    type: "message",
    data: { conversationId: "1" },
    content: { title: "New message" },
  });
};
```

Call `start()` at boot and do not `await` it at module scope, see [the lifecycle](docs/api.md#lifecycle). It never prompts: the permission prompt belongs behind a user action, such as a button that calls `enableNotifications`, and `display` answers `PERMISSION_REQUIRED` without calling the SDK when the person said no.

```tsx
import { Text } from "react-native";
import {
  ChimeProvider,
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

const Status = () => <Text>{useNotificationPermission().authorization}</Text>;

export const Root = () => (
  <ChimeProvider chime={chime}>
    <Replies />
    <Status />
  </ChimeProvider>
);
```

The [documentation](docs/index.md) covers the guarantees, the API and the adapters; start with [getting started](docs/getting-started.md).

## Packages

| Package                                                       | What it is                                                                                            |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [`@priemskiyyy/chime`](packages/core)                         | The runtime, the wire protocol, the mock adapter and the adapter test kit                             |
| [`@priemskiyyy/chime-react`](packages/react)                  | Provider and hooks for status, permission, push, interactions and badge, and the interaction consumer |
| [`@priemskiyyy/chime-expo`](packages/adapters/expo)           | Expo Notifications: push, permission, local display, scheduling, actions                              |
| [`@priemskiyyy/chime-firebase`](packages/adapters/firebase)   | Firebase Cloud Messaging as a push transport                                                          |
| [`@priemskiyyy/chime-notifee`](packages/adapters/notifee)     | Notifee as a local presenter, alone or paired with Firebase                                           |
| [`@priemskiyyy/chime-onesignal`](packages/adapters/onesignal) | OneSignal managed push                                                                                |

Peer ranges are in [choose an adapter](docs/adapters.md#packages-and-peers).

## Status

The API may still change between minor versions.

The native adapters are experimental. They are tested against in-process fakes whose types are checked against the real SDK declarations. The Expo adapter was exercised in the Relay example on an Android emulator, an iOS simulator, a Samsung Galaxy A14 and an iPhone 12 Pro. No other adapter has been run on a physical device, and none against APNs or FCM, or against a provider's servers from this repository: fake SDK tests are not device tests. The [verification matrix](docs/verification.md) says exactly what has been exercised and what has not.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) to run `pnpm check`, [SUPPORT.md](SUPPORT.md) for what a bug report needs, and [RELEASING.md](RELEASING.md) for publication.

## License

[MIT](LICENSE)
