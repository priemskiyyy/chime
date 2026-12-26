import { combine } from "@priemskiyyy/chime";
import { testNotificationAdapter } from "@priemskiyyy/chime/testing";

import { fakeNotifee, messages } from "src/fakeNotifee.fixture";
import { fakeTransport } from "src/fakeTransport.fixture";
import { notifee } from "src/notifee";

const platforms: Array<"ios" | "android"> = ["ios", "android"];

for (const platform of platforms) {
  testNotificationAdapter(`notifee ${platform}`, () => {
    const fake = fakeNotifee();

    return {
      adapter: notifee({
        sdk: fake.sdk,
        platform,
        android: { channel: messages },
      }),
      listeners: fake.listeners,
      emit: () => {
        fake.foreground({ type: 3, detail: { notification: { id: "test" } } });
      },
    };
  });

  testNotificationAdapter(`fcm+notifee ${platform}`, () => {
    const fake = fakeNotifee();

    return {
      adapter: combine({
        transport: fakeTransport(),
        presenter: notifee({
          sdk: fake.sdk,
          platform,
          android: { channel: messages },
        }),
      }),
      listeners: fake.listeners,
      emit: () => {
        fake.foreground({ type: 3, detail: { notification: { id: "test" } } });
      },
    };
  });
}
