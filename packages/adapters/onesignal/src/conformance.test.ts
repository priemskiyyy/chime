import { testNotificationAdapter } from "@priemskiyyy/chime/testing";
import { fakeOneSignal } from "src/fakeOneSignal.fixture";
import { oneSignal } from "src/oneSignal";

testNotificationAdapter("OneSignal", () => {
  const fake = fakeOneSignal();

  return {
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    emit: () => {
      fake.foreground();
    },
    listeners: fake.listeners,
  };
});
