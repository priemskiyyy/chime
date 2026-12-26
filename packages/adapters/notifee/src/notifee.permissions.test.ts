import { Chime } from "@priemskiyyy/chime";
import { expect, test } from "vitest";

import {
  fakeNotifee,
  messages,
  withAuthorization,
} from "src/fakeNotifee.fixture";
import { notifee } from "src/notifee";

test("every Notifee authorization status keeps its own meaning, and an iOS answer is final", async () => {
  const statuses: Array<
    [
      -1 | 0 | 1 | 2,
      "not-determined" | "denied" | "authorized" | "provisional",
      "yes" | "no" | "unknown",
    ]
  > = [
    [-1, "not-determined", "yes"],
    [0, "denied", "no"],
    [1, "authorized", "no"],
    [2, "provisional", "unknown"],
  ];

  for (const [status, authorization, canAsk] of statuses) {
    const fake = fakeNotifee();

    fake.sdk.getNotificationSettings.mockResolvedValue(
      withAuthorization(status),
    );

    const chime = new Chime({
      adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
      schema: {},
    });

    await chime.start();

    expect(await chime.permissions.refresh()).toMatchObject({
      status: "ready",
      authorization,
      canAsk,
    });
    chime.dispose();
  }
});

test("Android says whether a prompt is possible only before the first answer, because Notifee reports just denied or authorized there", async () => {
  const statuses: Array<[-1 | 0 | 1, "yes" | "unknown"]> = [
    [-1, "yes"],
    [0, "unknown"],
    [1, "unknown"],
  ];

  for (const [status, canAsk] of statuses) {
    const fake = fakeNotifee();

    fake.sdk.getNotificationSettings.mockResolvedValue(
      withAuthorization(status),
    );

    const chime = new Chime({
      adapter: notifee({
        sdk: fake.sdk,
        platform: "android",
        android: { channel: messages },
      }),
      schema: {},
    });

    await chime.start();
    expect(await chime.permissions.refresh()).toMatchObject({ canAsk });
    chime.dispose();
  }
});

test("iOS settings map their three states and Android reports only what it knows", async () => {
  const ios = fakeNotifee();

  ios.sdk.getNotificationSettings.mockResolvedValue({
    ...withAuthorization(1),
    ios: {
      ...withAuthorization(1).ios,
      alert: 1,
      badge: 0,
      sound: -1,
    },
  });

  const iosChime = new Chime({
    adapter: notifee({ sdk: ios.sdk, platform: "ios" }),
    schema: {},
  });

  await iosChime.start();

  expect(await iosChime.permissions.refresh()).toMatchObject({
    settings: { alert: "enabled", badge: "disabled", sound: "unsupported" },
  });
  iosChime.dispose();

  const android = fakeNotifee();

  const androidChime = new Chime({
    adapter: notifee({
      sdk: android.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema: {},
  });

  await androidChime.start();

  expect(await androidChime.permissions.refresh()).toMatchObject({
    authorization: "authorized",
    settings: { alert: "unknown", badge: "unsupported", sound: "unknown" },
  });
  androidChime.dispose();
});

test("a permission request passes the effective options to Notifee", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: {},
  });

  await chime.start();
  fake.sdk.requestPermission.mockResolvedValue(withAuthorization(2));

  expect(await chime.permissions.request({ provisional: true })).toMatchObject({
    status: "ready",
    authorization: "provisional",
  });
  expect(fake.sdk.requestPermission).toHaveBeenCalledWith({
    alert: true,
    sound: true,
    badge: true,
    provisional: true,
  });
  chime.dispose();
});

test("only Android can open the notification settings, because Notifee does nothing on iOS", async () => {
  const ios = fakeNotifee();
  const android = fakeNotifee();
  const iosAdapter = notifee({ sdk: ios.sdk, platform: "ios" });

  const androidAdapter = notifee({
    sdk: android.sdk,
    platform: "android",
    android: { channel: messages },
  });

  expect(iosAdapter.descriptor.operations).not.toContain("settings.open");
  expect(androidAdapter.descriptor.operations).toContain("settings.open");

  const iosChime = new Chime({ adapter: iosAdapter, schema: {} });
  const androidChime = new Chime({ adapter: androidAdapter, schema: {} });

  await iosChime.start();
  await androidChime.start();

  expect(await iosChime.permissions.openSettings()).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(ios.sdk.openNotificationSettings).not.toHaveBeenCalled();
  expect((await androidChime.permissions.openSettings()).status).toBe(
    "submitted",
  );
  expect(android.sdk.openNotificationSettings).toHaveBeenCalledTimes(1);
  iosChime.dispose();
  androidChime.dispose();
});
