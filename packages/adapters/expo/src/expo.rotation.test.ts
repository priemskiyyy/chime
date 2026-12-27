import { Chime } from "@priemskiyyy/chime";
import type { DevicePushToken } from "expo-notifications";
import { expo } from "src/expo";
import { fakeExpo, fakeExpoContext, wait } from "src/fakeExpo.fixture";
import { expect, test, vi } from "vitest";

test("each service token rotation is refreshed and a failed refresh never publishes a fabricated token", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: {},
  });

  const errors: string[] = [];

  client.events.on("error", ({ error }) => errors.push(error.code));
  await client.start();

  const rotate = fake.sdk.addPushTokenListener.mock.calls[0]?.[0];

  rotate?.({ type: "ios", data: "one" });
  rotate?.({ type: "ios", data: "one" });
  rotate?.({ type: "ios", data: "two" });
  await vi.waitFor(() => expect(client.push.get().freshness).toBe("current"));

  expect(fake.sdk.getExpoPushTokenAsync).toHaveBeenCalledTimes(2);
  fake.sdk.getExpoPushTokenAsync.mockRejectedValueOnce(new Error("offline"));
  rotate?.({ type: "ios", data: "three" });
  await vi.waitFor(() => expect(errors).toEqual(["NATIVE_REJECTION"]));

  expect(client.push.get().freshness).toBe("stale");
  expect(client.push.get().endpoints).toEqual([]);
  client.dispose();
});

test("a service token refresh superseded by a newer rotation is never published", async () => {
  const fake = fakeExpo();

  fake.sdk.getExpoPushTokenAsync
    .mockImplementationOnce(async () => {
      await wait(20);

      return { type: "expo", data: "superseded" };
    })
    .mockImplementationOnce(async () => ({ type: "expo", data: "latest" }));

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: {},
  });

  const published: string[] = [];

  client.push.subscribe(() => {
    for (const endpoint of client.push.get().endpoints) {
      published.push(endpoint.value);
    }
  });
  await client.start();

  const rotate = fake.sdk.addPushTokenListener.mock.calls[0]?.[0];

  rotate?.({ type: "ios", data: "one" });
  rotate?.({ type: "ios", data: "two" });
  await wait(40);

  expect(published).toEqual(["latest"]);
  expect(client.push.get().endpoints).toEqual([
    { provider: "expo", kind: "expo-token", value: "latest" },
  ]);
  client.dispose();
});

test("retained token callbacks cannot acquire service tokens after disposal", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: {},
  });

  await client.start();

  const rotate = fake.sdk.addPushTokenListener.mock.calls[0]?.[0];

  client.dispose();
  rotate?.({ type: "ios", data: "late" });

  expect(fake.sdk.getExpoPushTokenAsync).not.toHaveBeenCalled();
});

test("disposal from a token-state observer prevents the subsequent service request", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: {},
  });

  client.push.subscribe(() => client.dispose());
  await client.start();
  fake.sdk.addPushTokenListener.mock.calls[0]?.[0]({
    type: "ios",
    data: "rotated",
  });

  expect(fake.sdk.getExpoPushTokenAsync).not.toHaveBeenCalled();
});

test("a newer token rotation is refreshed even when the older service request fails", async () => {
  const fake = fakeExpo();

  fake.sdk.getExpoPushTokenAsync.mockRejectedValueOnce(
    new Error("old request failed"),
  );

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: {},
  });

  await client.start();

  const rotate = fake.sdk.addPushTokenListener.mock.calls[0]?.[0];

  rotate?.({ type: "ios", data: "one" });
  rotate?.({ type: "ios", data: "two" });
  await vi.waitFor(() =>
    expect(fake.sdk.getExpoPushTokenAsync).toHaveBeenCalledTimes(2),
  );

  expect(client.push.get()).toMatchObject({
    freshness: "current",
    endpoints: [{ value: "expo-token" }],
  });
  client.dispose();
});

// The pinned iOS module resolves the token request and emits the same token as an event.
const echoDeviceToken = (fake: ReturnType<typeof fakeExpo>) => {
  const request = async () => {
    setTimeout(() => {
      fake.sdk.addPushTokenListener.mock.calls[0]?.[0]({
        type: "ios",
        data: "apns",
      });
    }, 0);

    return { type: "ios", data: "apns" } satisfies DevicePushToken;
  };

  fake.sdk.getDevicePushTokenAsync.mockImplementation(request);
  fake.sdk.getExpoPushTokenAsync.mockImplementation(async (options) => {
    await (options?.devicePushToken ?? request());
    await wait(5);

    return { type: "expo", data: "expo-token" };
  });
};

test("the token event iOS emits for a service token request is not a rotation", async () => {
  const fake = fakeExpo();

  echoDeviceToken(fake);

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: {},
  });

  await client.start();

  expect(await client.push.register()).toMatchObject({
    freshness: "current",
    endpoints: [{ kind: "expo-token", value: "expo-token" }],
  });
  await wait(30);

  expect(fake.sdk.getExpoPushTokenAsync).toHaveBeenCalledTimes(1);
  expect(client.push.get()).toMatchObject({
    freshness: "current",
    endpoints: [{ kind: "expo-token", value: "expo-token" }],
  });
  client.dispose();
});

test("the token event iOS emits for a native token request keeps the registration current", async () => {
  const fake = fakeExpo();

  echoDeviceToken(fake);

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: {},
  });

  let changes = 0;

  client.push.subscribe(() => {
    changes += 1;
  });
  await client.start();
  await client.push.register();
  await wait(30);

  const settled = changes;

  expect(client.push.get()).toMatchObject({
    freshness: "current",
    endpoints: [{ kind: "apns-token", value: "apns" }],
  });
  fake.sdk.addPushTokenListener.mock.calls[0]?.[0]({
    type: "ios",
    data: "apns",
  });

  expect(changes).toBe(settled);
  client.dispose();
});

test("a rotation that lands while a registration is in flight wins over the older token", async () => {
  const fake = fakeExpo();

  fake.sdk.getDevicePushTokenAsync.mockImplementationOnce(async () => {
    await wait(10);

    return { type: "ios", data: "old" };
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

  const registering = client.push.register();

  fake.sdk.addPushTokenListener.mock.calls[0]?.[0]({
    type: "ios",
    data: "new",
  });
  await registering;
  await wait(20);

  expect(client.push.get().endpoints).toEqual([
    { provider: "expo", kind: "apns-token", value: "new" },
  ]);
  client.dispose();
});

test("a refresh that finishes after disposal publishes nothing", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();

  fake.sdk.getExpoPushTokenAsync.mockImplementation(async () => {
    await wait(10);

    return { type: "expo", data: "expo-token" };
  });
  expo({
    sdk: fake.sdk,
    platform: "ios",
    push: { service: "expo", project: { id: "project" } },
  }).acquire(subject.context);
  fake.sdk.addPushTokenListener.mock.calls[0]?.[0]({
    type: "ios",
    data: "rotated",
  });
  subject.dispose();
  await wait(30);

  expect(subject.sink.registration.mock.calls).toEqual([
    [{ endpoints: [], freshness: "stale", subscription: "not-applicable" }],
  ]);
  expect(subject.sink.error).not.toHaveBeenCalled();
});

test("a service request superseded by a newer rotation reports nothing when it fails", async () => {
  const fake = fakeExpo();

  fake.sdk.getExpoPushTokenAsync
    .mockImplementationOnce(async () => {
      await wait(20);

      throw new Error("superseded request failed");
    })
    .mockImplementationOnce(async () => ({ type: "expo", data: "latest" }));

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: {},
  });

  const errors: string[] = [];

  client.events.on("error", ({ error }) => errors.push(error.code));
  await client.start();

  const rotate = fake.sdk.addPushTokenListener.mock.calls[0]?.[0];

  rotate?.({ type: "ios", data: "one" });
  rotate?.({ type: "ios", data: "two" });
  await wait(40);

  expect(errors).toEqual([]);
  expect(client.push.get().endpoints).toEqual([
    { provider: "expo", kind: "expo-token", value: "latest" },
  ]);
  client.dispose();
});
