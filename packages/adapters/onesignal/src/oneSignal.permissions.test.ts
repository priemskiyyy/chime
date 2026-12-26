import { expect, test } from "vitest";
import { z } from "zod";
import { Chime } from "@priemskiyyy/chime";
import type { PermissionState } from "@priemskiyyy/chime";
import { fakeOneSignal } from "src/fakeOneSignal.fixture";
import { oneSignal } from "src/oneSignal";

const create = (platform: "ios" | "android") => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform }),
    schema: { message: z.string() },
  });

  return { fake, client };
};

test("Android reads authorization from the permission and asks only while the prompt is still available", async () => {
  const { fake, client } = create("android");

  fake.sdk.Notifications.getPermissionAsync.mockResolvedValue(false);
  fake.sdk.Notifications.canRequestPermission.mockResolvedValue(true);
  await client.start();

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "not-determined",
    canAsk: "yes",
  });

  fake.sdk.Notifications.canRequestPermission.mockResolvedValue(false);

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "denied",
    canAsk: "no",
  });

  fake.sdk.Notifications.getPermissionAsync.mockResolvedValue(true);

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "authorized",
    canAsk: "no",
  });
  expect(fake.sdk.Notifications.permissionNative).not.toHaveBeenCalled();
  client.dispose();
});

test.each<[number, PermissionState["authorization"]]>([
  [0, "not-determined"],
  [1, "denied"],
  [2, "authorized"],
  [3, "provisional"],
  [4, "ephemeral"],
])(
  "iOS maps OneSignal's native permission %i to %s",
  async (code, expected) => {
    const { fake, client } = create("ios");

    fake.sdk.Notifications.permissionNative.mockResolvedValue(code);
    await client.start();

    expect((await client.permissions.refresh()).authorization).toBe(expected);
    expect(fake.sdk.Notifications.getPermissionAsync).not.toHaveBeenCalled();
    client.dispose();
  },
);

test("a native permission code this adapter does not know is unknown, never undefined", async () => {
  const { fake, client } = create("ios");
  const future: number = 7;

  fake.sdk.Notifications.permissionNative.mockResolvedValue(future);
  await client.start();

  expect((await client.permissions.refresh()).authorization).toBe("unknown");
  client.dispose();
});

test("the read reports every setting as unknown, since OneSignal exposes only a grant", async () => {
  const { client } = create("ios");

  await client.start();

  expect((await client.permissions.refresh()).settings).toEqual({
    alert: "unknown",
    sound: "unknown",
    badge: "unknown",
  });
  client.dispose();
});

test("a request prompts without OneSignal's settings fallback, then reads the state again", async () => {
  const { fake, client } = create("ios");

  await client.start();
  fake.sdk.Notifications.permissionNative.mockResolvedValue(1);

  expect(await client.permissions.request()).toMatchObject({
    authorization: "denied",
  });
  expect(
    fake.sdk.Notifications.requestPermission,
  ).toHaveBeenCalledExactlyOnceWith(false);
  client.dispose();
});

test("an option OneSignal cannot honor is refused rather than ignored", async () => {
  const { fake, client } = create("ios");

  await client.start();

  expect((await client.permissions.request({ sound: false })).error?.code).toBe(
    "UNSUPPORTED_OPERATION",
  );
  expect(fake.sdk.Notifications.requestPermission).not.toHaveBeenCalled();
  client.dispose();
});

test.each([
  ["alert", { alert: false }],
  ["sound", { sound: false }],
  ["badge", { badge: false }],
  ["provisional", { provisional: true }],
])(
  "%s alone is refused on both platforms and prompts nothing",
  async (_name, options) => {
    const platforms: Array<"ios" | "android"> = ["ios", "android"];

    for (const platform of platforms) {
      const { fake, client } = create(platform);

      await client.start();

      expect((await client.permissions.request(options)).error).toMatchObject({
        code: "UNSUPPORTED_OPERATION",
        operation: "onesignal.permission.options",
      });
      expect(fake.sdk.Notifications.requestPermission).not.toHaveBeenCalled();
      client.dispose();
    }
  },
);

test("a request that outlives disposal makes no further SDK call", async () => {
  const { fake, client } = create("ios");
  const answer = fake.defer<boolean>();

  fake.sdk.Notifications.requestPermission.mockReturnValue(answer.promise);
  await client.start();
  await client.permissions.refresh();

  const pending = client.permissions.request();

  client.dispose();

  const asked = fake.sdk.Notifications.canRequestPermission.mock.calls.length;
  const native = fake.sdk.Notifications.permissionNative.mock.calls.length;

  answer.resolve(true);
  await pending;
  await fake.settle();

  expect(fake.sdk.Notifications.canRequestPermission).toHaveBeenCalledTimes(
    asked,
  );
  expect(fake.sdk.Notifications.permissionNative).toHaveBeenCalledTimes(native);
});

test("a read that outlives disposal makes no further SDK call", async () => {
  const { fake, client } = create("ios");
  const answer = fake.defer<boolean>();

  await client.start();
  await client.permissions.refresh();
  fake.sdk.Notifications.canRequestPermission.mockReturnValue(answer.promise);

  const pending = client.permissions.refresh();

  client.dispose();

  const native = fake.sdk.Notifications.permissionNative.mock.calls.length;

  answer.resolve(true);
  await pending;
  await fake.settle();

  expect(fake.sdk.Notifications.permissionNative).toHaveBeenCalledTimes(native);
});
