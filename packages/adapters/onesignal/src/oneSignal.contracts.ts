import { Chime } from "@priemskiyyy/chime";
import type { EndpointOf, NativeEventOf, PlatformOS } from "@priemskiyyy/chime";
import type { OneSignal, OSNotification } from "react-native-onesignal";
import { expectTypeOf } from "vitest";
import { z } from "zod";
import { oneSignal } from "src/oneSignal";
import type { OneSignalAdapterOptions } from "src/types/OneSignalAdapterOptions";
import type { OneSignalEndpoint } from "src/types/OneSignalEndpoint";
import type { OneSignalLike } from "src/types/OneSignalLike";

export const verifyOneSignalSdk = (sdk: typeof OneSignal) => {
  const adapter = oneSignal({ sdk, platform: "ios" });
  const chime = new Chime({ adapter, schema: { message: z.string() } });
  const like: OneSignalLike = sdk;

  expectTypeOf(adapter.native).toEqualTypeOf<typeof OneSignal>();
  expectTypeOf<EndpointOf<typeof adapter>>().toEqualTypeOf<OneSignalEndpoint>();
  expectTypeOf<NativeEventOf<typeof adapter>>().toEqualTypeOf<OSNotification>();
  expectTypeOf(chime.push.get().endpoints).toEqualTypeOf<OneSignalEndpoint[]>();
  expectTypeOf<
    OneSignalAdapterOptions<typeof OneSignal>["platform"]
  >().toEqualTypeOf<PlatformOS>();
  expectTypeOf<OneSignalEndpoint["kind"]>().toEqualTypeOf<
    "subscription-id" | "native-token"
  >();

  chime.events.on("received", ({ native }) => {
    expectTypeOf(native).toEqualTypeOf<OSNotification>();
  });

  // @ts-expect-error -- a value Platform.OS can never report is refused.
  oneSignal({ sdk, platform: "linux" });

  // @ts-expect-error -- the platform is required, permission reads differ between them.
  oneSignal({ sdk });

  // @ts-expect-error -- the adapter takes the SDK, never the app ID to initialize it with.
  oneSignal({ sdk, platform: "ios", appId: "app-id" });

  // @ts-expect-error -- an object that is not the OneSignal export is refused.
  oneSignal({ sdk: { Notifications: {}, User: {} }, platform: "ios" });

  expectTypeOf(like).toEqualTypeOf<OneSignalLike>();
  expectTypeOf<OneSignalLike>().not.toHaveProperty("login");
  expectTypeOf<OneSignalLike>().not.toHaveProperty("initialize");
  expectTypeOf<OneSignalLike["User"]>().not.toHaveProperty("addEmail");
  expectTypeOf<OneSignalLike["User"]["pushSubscription"]>().not.toHaveProperty(
    "optIn",
  );
  expectTypeOf<OneSignalLike["User"]["pushSubscription"]>().not.toHaveProperty(
    "optOut",
  );
  expectTypeOf<{
    provider: "onesignal";
    kind: "email";
    value: string;
  }>().not.toExtend<OneSignalEndpoint>();
};
