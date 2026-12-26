import { expect, test } from "vitest";
import { z } from "zod";
import { Chime } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import { fakeExpo } from "src/fakeExpo.fixture";

test("keeps Expo service tokens and native APNs and FCM tokens distinct", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: { message: z.string() },
  });

  await client.start();

  expect(fake.sdk.getExpoPushTokenAsync).not.toHaveBeenCalled();

  await client.push.register();

  expect(client.push.get().endpoints).toEqual([
    { provider: "expo", kind: "expo-token", value: "expo-token" },
  ]);
  expect(fake.sdk.getExpoPushTokenAsync).toHaveBeenCalledWith({
    projectId: "project",
    devicePushToken: { type: "ios", data: "apns" },
  });
  client.dispose();
});

test("native tokens keep their platform and follow rotations", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: { message: z.string() },
  });

  await client.start();
  await client.push.register();

  expect(client.push.get().endpoints).toEqual([
    { provider: "expo", kind: "apns-token", value: "apns" },
  ]);
  fake.sdk.addPushTokenListener.mock.calls[0]?.[0]({
    type: "android",
    data: "fcm",
  });

  expect(client.push.get().endpoints).toEqual([
    { provider: "expo", kind: "fcm-token", value: "fcm" },
  ]);
  client.dispose();
});

test("a token the adapter cannot route is ignored on rotation and refused on request", async () => {
  const fake = fakeExpo();

  fake.sdk.getDevicePushTokenAsync.mockResolvedValue({
    type: "web",
    data: { endpoint: "https://push.example", keys: { p256dh: "", auth: "" } },
  });

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: {},
  });

  await client.start();
  fake.sdk.addPushTokenListener.mock.calls[0]?.[0]({
    type: "web",
    data: { endpoint: "https://push.example", keys: { p256dh: "", auth: "" } },
  });

  expect(client.push.get().status).toBe("uninitialized");
  expect(await client.push.register()).toMatchObject({
    status: "unsupported",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  client.dispose();
});

test("a failed device token request is a native rejection and keeps the earlier endpoints", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
    }),
    schema: {},
  });

  await client.start();
  await client.push.register();
  fake.sdk.getDevicePushTokenAsync.mockRejectedValueOnce(new Error("offline"));

  expect(await client.push.refresh()).toMatchObject({
    status: "error",
    freshness: "stale",
    endpoints: [{ value: "apns" }],
    error: { code: "NATIVE_REJECTION" },
  });
  client.dispose();
});
