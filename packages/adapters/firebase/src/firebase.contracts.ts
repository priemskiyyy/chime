import type * as Messaging from "@react-native-firebase/messaging";
import type {
  Messaging as MessagingInstance,
  RemoteMessage,
} from "@react-native-firebase/messaging";
import { Chime } from "@priemskiyyy/chime";
import type { PlatformOS } from "@priemskiyyy/chime";
import { expectTypeOf } from "vitest";

import { fakeFirebase } from "src/fakeFirebase.fixture";
import { firebase } from "src/firebase";
import type { FirebaseEndpoint } from "src/types/FirebaseEndpoint";
import type { FirebaseLike } from "src/types/FirebaseLike";

type Fake = ReturnType<typeof fakeFirebase>;

declare const sdk: typeof Messaging;
declare const messaging: MessagingInstance;
declare const os: PlatformOS;

export const real: FirebaseLike<MessagingInstance> = sdk;

export const fake: FirebaseLike<Fake["messaging"]> = fakeFirebase().sdk;

expectTypeOf<keyof Fake["sdk"]>().toEqualTypeOf<keyof FirebaseLike>();
expectTypeOf<keyof Fake["sdk"]>().toExtend<keyof typeof Messaging>();

export const chime = new Chime({
  adapter: firebase({ sdk, messaging, platform: "ios" }),
  schema: {},
});

expectTypeOf(chime.native).toEqualTypeOf<
  | { status: "unavailable" }
  | {
      status: "available";
      adapter: { sdk: typeof Messaging; messaging: MessagingInstance };
    }
>();
expectTypeOf(chime.push.get().endpoints).toEqualTypeOf<FirebaseEndpoint[]>();

chime.events.on("received", ({ native }) => {
  expectTypeOf(native).toEqualTypeOf<RemoteMessage>();
});

// @ts-expect-error the Messaging instance is required.
firebase({ sdk, platform: "ios" });

// @ts-expect-error the platform is required.
firebase({ sdk, messaging });

firebase({ sdk, messaging, platform: os });

// @ts-expect-error the platform is one of Platform.OS' values.
firebase({ sdk, messaging, platform: "linux" });

firebase({
  // @ts-expect-error an object that is not the messaging module is refused.
  sdk: { getToken: async () => "token" },
  messaging,
  platform: "ios",
});

firebase({
  // @ts-expect-error getToken answers a promise of text, which the adapter registers.
  sdk: { ...sdk, getToken: async () => 1 },
  messaging,
  platform: "ios",
});

firebase({
  // @ts-expect-error a subscription answers the function that removes it, which cleanup calls.
  sdk: { ...sdk, onTokenRefresh: () => {} },
  messaging,
  platform: "ios",
});

declare const otherSdk: FirebaseLike<{ other: true }>;

// @ts-expect-error the module and the instance it serves must agree.
firebase({ sdk: otherSdk, messaging, platform: "ios" });
