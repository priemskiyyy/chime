import { testNotificationAdapter } from "@priemskiyyy/chime/testing";
import { expo } from "src/expo";
import { fakeExpo, fakeExpoNotification } from "src/fakeExpo.fixture";

testNotificationAdapter("Expo", () => {
  const fake = fakeExpo();

  return {
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    listeners: fake.listeners,
    emit: () => {
      fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
        fakeExpoNotification(),
      );
    },
  };
});

testNotificationAdapter("Expo on Android", () => {
  const fake = fakeExpo();

  return {
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
      android: { channel: { id: "messages", name: "Messages" } },
    }),
    listeners: fake.listeners,
    emit: () => {
      fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
        fakeExpoNotification(),
      );
    },
  };
});
