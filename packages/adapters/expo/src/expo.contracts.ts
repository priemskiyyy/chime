import type * as Notifications from "expo-notifications";
import type * as TaskManager from "expo-task-manager";
import { expectTypeOf } from "vitest";
import { Chime } from "@priemskiyyy/chime";
import type { NativeEventOf, PlatformOS } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import type { ExpoAdapterOptions } from "src/types/ExpoAdapterOptions";
import type { ExpoEndpoint } from "src/types/ExpoEndpoint";
import type { ExpoEvent } from "src/types/ExpoEvent";
import type { ExpoLike } from "src/types/ExpoLike";
import type { ExpoTaskManagerLike } from "src/types/ExpoTaskManagerLike";

declare const notifications: typeof Notifications;
declare const taskManager: typeof TaskManager;
declare const os: PlatformOS;

export const sdk: ExpoLike = notifications;
export const manager: ExpoTaskManagerLike = taskManager;

export const adapter = expo({
  sdk: notifications,
  platform: "android",
  push: { service: "expo", project: { id: "project" } },
  android: { channel: { id: "messages", name: "Messages" } },
  background: { manager: taskManager, task: { id: "notifications" } },
});

export const chime = new Chime({ adapter, schema: {} });

expectTypeOf(adapter.native).toEqualTypeOf<typeof Notifications>();
expectTypeOf<NativeEventOf<typeof adapter>>().toEqualTypeOf<ExpoEvent>();
expectTypeOf(chime.push.get().endpoints).toEqualTypeOf<ExpoEndpoint[]>();
expectTypeOf<ExpoAdapterOptions<ExpoLike>["sdk"]>().toEqualTypeOf<ExpoLike>();

expectTypeOf<ExpoEvent>().toEqualTypeOf<
  Notifications.Notification | Notifications.NotificationTaskPayload
>();

expectTypeOf<
  typeof Notifications.DEFAULT_ACTION_IDENTIFIER
>().toEqualTypeOf<"expo.modules.notifications.actions.DEFAULT">();

expectTypeOf<
  ReturnType<typeof Notifications.scheduleNotificationAsync>
>().toEqualTypeOf<Promise<string>>();

expectTypeOf<
  ReturnType<typeof Notifications.setBadgeCountAsync>
>().toEqualTypeOf<Promise<boolean>>();

expectTypeOf<
  ReturnType<typeof Notifications.getBadgeCountAsync>
>().toEqualTypeOf<Promise<number>>();

expectTypeOf<
  ReturnType<typeof Notifications.getLastNotificationResponseAsync>
>().toEqualTypeOf<Promise<Notifications.NotificationResponse | null>>();

expectTypeOf<
  ReturnType<typeof Notifications.registerTaskAsync>
>().toEqualTypeOf<Promise<null>>();

expectTypeOf<
  Parameters<typeof Notifications.scheduleNotificationAsync>[0]["trigger"]
>().toEqualTypeOf<Notifications.NotificationTriggerInput>();

declare const drifted: Omit<ExpoLike, "getBadgeCountAsync"> & {
  getBadgeCountAsync: () => Promise<string>;
};

declare const incomplete: Omit<ExpoLike, "registerTaskAsync">;

expo({
  // @ts-expect-error -- an object that is not the Expo Notifications module is refused.
  sdk: { getPermissionsAsync: async () => ({}) },
  platform: "ios",
  push: { service: "native" },
});

expo({
  // @ts-expect-error -- a module whose badge count is no longer a number is refused.
  sdk: drifted,
  platform: "ios",
  push: { service: "native" },
});

expo({
  // @ts-expect-error -- a module without registerTaskAsync is refused.
  sdk: incomplete,
  platform: "ios",
  push: { service: "native" },
});

expo({
  sdk: notifications,
  platform: os,
  push: { service: "native" },
  android: { channel: { id: "relay", name: "Relay" } },
});

expo({
  sdk: notifications,
  // @ts-expect-error -- platform is the PlatformOS union of React Native's Platform.OS.
  platform: "linux",
  push: { service: "native" },
});

expectTypeOf<
  ExpoAdapterOptions<ExpoLike>["platform"]
>().toEqualTypeOf<PlatformOS>();

expo({
  sdk: notifications,
  platform: "ios",
  // @ts-expect-error -- an Expo service token needs the EAS project id.
  push: { service: "expo" },
});

expo({
  sdk: notifications,
  platform: "ios",
  push: { service: "native" },
  android: { channel: { id: "messages", name: "Messages" } },
});

expo({
  sdk: notifications,
  platform: "android",
  push: { service: "native" },
  android: {
    // @ts-expect-error -- a channel needs a name as well as an id.
    channel: { id: "messages" },
  },
});

expo({
  sdk: notifications,
  platform: "android",
  push: { service: "native" },
  background: {
    // @ts-expect-error -- the task manager must provide isTaskDefined as well as defineTask.
    manager: { defineTask: () => undefined },
    task: { id: "task" },
  },
});

expo({
  sdk: notifications,
  platform: "ios",
  push: { service: "native" },
  foreground: {
    // @ts-expect-error -- a foreground delegate is a complete NotificationBehavior.
    delegate: { shouldShowBanner: true },
  },
});

expo({
  sdk: notifications,
  platform: "android",
  push: { service: "native" },
  android: {
    channel: { id: "messages", name: "Messages", importance: "high" },
  },
});

expo({
  sdk: notifications,
  platform: "android",
  push: { service: "native" },
  android: {
    channel: {
      id: "messages",
      name: "Messages",
      // @ts-expect-error -- importance is low, default or high.
      importance: "max",
    },
  },
});
