import type NotifeeSdk from "@notifee/react-native";
import type { Event } from "@notifee/react-native";
import { Chime } from "@priemskiyyy/chime";
import type {
  NativeEventOf,
  NativeSnapshot,
  PlatformOS,
} from "@priemskiyyy/chime";
import { expectTypeOf } from "vitest";

import { notifee } from "src/notifee";
import type { NotifeeLike } from "src/types/NotifeeLike";

export const verifyNotifeeSdk = (sdk: typeof NotifeeSdk) => {
  const adapter = notifee({
    sdk,
    platform: "android",
    android: { channel: { id: "messages", name: "Messages" } },
  });

  const chime = new Chime({ adapter, schema: {} });

  expectTypeOf(sdk).toExtend<NotifeeLike>();
  expectTypeOf(adapter.native).toEqualTypeOf<typeof NotifeeSdk>();
  expectTypeOf<NativeEventOf<typeof adapter>>().toEqualTypeOf<Event>();
  expectTypeOf(chime.native).toEqualTypeOf<NativeSnapshot<typeof adapter>>();

  return chime;
};

// @ts-expect-error -- an object that is not the Notifee module is refused.
notifee({ sdk: { displayNotification: async () => "id" }, platform: "ios" });

export const missingPlatform = (sdk: typeof NotifeeSdk) =>
  // @ts-expect-error -- the platform is required.
  notifee({ sdk });

export const unknownPlatform = (sdk: typeof NotifeeSdk) =>
  // @ts-expect-error -- the platform is a React Native Platform.OS value.
  notifee({ sdk, platform: "linux" });

export const platformOs = (sdk: typeof NotifeeSdk, platform: PlatformOS) =>
  notifee({
    sdk,
    platform,
    android: { channel: { id: "messages", name: "Messages" } },
  });

export const androidOptionsOnIos = (sdk: typeof NotifeeSdk) =>
  notifee({
    sdk,
    platform: "ios",
    android: { channel: { id: "messages", name: "Messages" } },
  });

export const unnamedChannel = (sdk: typeof NotifeeSdk) =>
  // @ts-expect-error -- a default channel needs a name as well as an ID, whatever the platform.
  notifee({ sdk, platform: "ios", android: { channel: { id: "x" } } });

export const importantChannel = (sdk: typeof NotifeeSdk) =>
  notifee({
    sdk,
    platform: "android",
    android: {
      channel: { id: "messages", name: "Messages", importance: "high" },
    },
  });

export const unknownImportance = (sdk: typeof NotifeeSdk) =>
  notifee({
    sdk,
    platform: "android",
    android: {
      channel: {
        id: "messages",
        name: "Messages",
        // @ts-expect-error -- importance is low, default or high.
        importance: "max",
      },
    },
  });
