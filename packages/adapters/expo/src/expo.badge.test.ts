import { Chime } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import {
  fakeExpo,
  fakeExpoNotification,
  fakeExpoPermissions,
} from "src/fakeExpo.fixture";
import { expect, test } from "vitest";
import { z } from "zod";

const createClient = (
  sdk: ReturnType<typeof fakeExpo>["sdk"],
  platform: "ios" | "android",
) =>
  new Chime({
    adapter: expo({ sdk, platform, push: { service: "native" } }),
    schema: { message: z.string() },
  });

// As `BadgeHelper.kt` of expo-notifications 57.0.21: the count is a field of the process, and 0 is `cancelAll()`.
const createAndroidPhone = () => {
  let shown = [fakeExpoNotification('chime:1:["default","expo","unread"]')];

  return {
    startProcess: () => {
      const { sdk } = fakeExpo();
      let count = 0;

      sdk.getPresentedNotificationsAsync.mockImplementation(async () => shown);
      sdk.getBadgeCountAsync.mockImplementation(async () => count);
      sdk.setBadgeCountAsync.mockImplementation(async (next) => {
        if (next === 0) {
          shown = [];
        }

        count = next;

        return true;
      });

      return sdk;
    },
  };
};

test("an app that clears its badge on Android keeps the notifications that nobody has read", async () => {
  const client = createClient(createAndroidPhone().startProcess(), "android");

  await client.start();

  const cleared = await client.badge.set(0);

  expect(await client.displayed.list()).toMatchObject({
    value: { refs: [{ id: "unread" }] },
  });
  expect(cleared).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  client.dispose();
});

test("no count is told on Android, where Expo forgets it with the process", async () => {
  const phone = createAndroidPhone();
  const before = phone.startProcess();

  await before.setBadgeCountAsync(2);

  const client = createClient(phone.startProcess(), "android");

  await client.start();

  expect(client.badge.get()).toMatchObject({ status: "unsupported" });
  expect(await client.badge.refresh()).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(client.operations).not.toContain("badge.read");
  expect(client.operations).not.toContain("badge.set");
  client.dispose();
});

test("iOS reads and writes the badge of the icon", async () => {
  const { sdk } = fakeExpo();
  const client = createClient(sdk, "ios");

  sdk.getBadgeCountAsync.mockResolvedValue(9);
  await client.start();

  expect(await client.badge.refresh()).toEqual({ status: "ready", value: 9 });
  expect(await client.badge.set(0)).toEqual({ status: "ready", value: 0 });
  expect(sdk.setBadgeCountAsync).toHaveBeenCalledExactlyOnceWith(0);
  client.dispose();
});

test("an iOS badge write refused for lack of permission is a permission failure, not an unsupported operation", async () => {
  const fake = fakeExpo();

  fake.sdk.setBadgeCountAsync.mockResolvedValue(false);
  fake.sdk.getPermissionsAsync.mockResolvedValue(
    fakeExpoPermissions({ ios: { status: 2, allowsBadge: false } }),
  );

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: {},
  });

  await client.start();

  expect(await client.badge.set(2)).toMatchObject({
    status: "failed",
    error: { code: "PERMISSION_REQUIRED" },
  });

  fake.sdk.getPermissionsAsync.mockResolvedValue(
    fakeExpoPermissions({ ios: { status: 1 } }),
  );

  expect(await client.badge.set(2)).toMatchObject({
    status: "failed",
    error: { code: "PERMISSION_REQUIRED" },
  });

  fake.sdk.getPermissionsAsync.mockResolvedValue(
    fakeExpoPermissions({ ios: { status: 2, allowsBadge: true } }),
  );

  expect(await client.badge.set(2)).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  client.dispose();
});
