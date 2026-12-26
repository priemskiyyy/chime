import { expect, test } from "vitest";
import { z } from "zod";
import { Chime } from "@priemskiyyy/chime";

import { fakeFirebase } from "src/fakeFirebase.fixture";
import { firebase } from "src/firebase";

const start = async (platform: "ios" | "android" = "ios") => {
  const fixture = fakeFirebase();

  const client = new Chime({
    adapter: firebase({ ...fixture, platform }),
    schema: { message: z.string() },
  });

  await client.start();

  return { fixture, client };
};

test("registration is explicit, keeps FCM identity and preserves native input", async () => {
  const fixture = fakeFirebase();
  const adapter = firebase({ ...fixture, platform: "ios" });

  const client = new Chime({
    adapter,
    schema: { message: z.string() },
  });

  await client.start();

  expect(fixture.sdk.getToken).not.toHaveBeenCalled();
  expect(fixture.sdk.requestPermission).not.toHaveBeenCalled();

  await client.push.register();

  expect(client.push.get().endpoints).toEqual([
    { provider: "firebase", kind: "fcm-token", value: "fcm-token" },
  ]);
  expect(fixture.sdk.registerDeviceForRemoteMessages).toHaveBeenCalledWith(
    fixture.messaging,
  );
  fixture.emit.token("rotated");

  expect(client.push.get().endpoints[0]?.value).toBe("rotated");

  await client.permissions.request({ provisional: true });

  expect(fixture.sdk.requestPermission).toHaveBeenCalledWith(
    fixture.messaging,
    { alert: true, badge: true, sound: true, provisional: true },
  );
  client.dispose();

  expect(fixture.listeners()).toBe(0);
});

test("disposal while remote registration waits prevents token acquisition", async () => {
  const fixture = fakeFirebase();
  let finish = () => undefined;

  fixture.sdk.registerDeviceForRemoteMessages.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = () => {
          resolve();

          return undefined;
        };
      }),
  );

  const client = new Chime({
    adapter: firebase({ ...fixture, platform: "ios" }),
    schema: {},
  });

  await client.start();

  const registering = client.push.register();

  client.dispose();
  finish();
  await registering;

  expect(fixture.sdk.getToken).not.toHaveBeenCalled();
});

test("a device the SDK reports registered is not registered again, as on Android", async () => {
  const { fixture, client } = await start("android");

  fixture.sdk.isDeviceRegisteredForRemoteMessages.mockReturnValue(true);
  await client.push.register();
  await client.push.register();

  expect(fixture.sdk.registerDeviceForRemoteMessages).not.toHaveBeenCalled();
  expect(client.push.get().endpoints[0]?.value).toBe("fcm-token");
  client.dispose();
});

test("an unregistered device registers with APNs once, then asks for the token", async () => {
  const { fixture, client } = await start();

  await client.push.register();
  await client.push.refresh();
  await client.push.register();

  expect(fixture.sdk.registerDeviceForRemoteMessages).toHaveBeenCalledOnce();
  expect(fixture.sdk.getToken).toHaveBeenCalledTimes(3);
  expect(
    fixture.sdk.registerDeviceForRemoteMessages.mock.invocationCallOrder[0],
  ).toBeLessThan(fixture.sdk.getToken.mock.invocationCallOrder[0] ?? 0);
  client.dispose();
});

test("a failed APNs registration asks for no token, reports a native rejection and can be retried", async () => {
  const { fixture, client } = await start();

  fixture.sdk.registerDeviceForRemoteMessages.mockRejectedValueOnce(
    new Error("messaging/registration-timeout"),
  );
  await client.push.register();

  expect(fixture.sdk.getToken).not.toHaveBeenCalled();
  expect(client.push.get().status).toBe("error");
  expect(client.push.get().error?.code).toBe("NATIVE_REJECTION");
  expect(client.push.get().error?.message).not.toContain(
    "registration-timeout",
  );

  await client.push.register();

  expect(client.push.get().status).toBe("ready");
  expect(client.push.get().endpoints[0]?.value).toBe("fcm-token");
  client.dispose();
});

test("a rotation that lands while a token is being fetched wins over the older answer", async () => {
  const { fixture, client } = await start();
  let answer = (_token: string) => undefined;

  fixture.sdk.getToken.mockImplementation(
    () =>
      new Promise((resolve) => {
        answer = (token) => {
          resolve(token);

          return undefined;
        };
      }),
  );
  fixture.sdk.isDeviceRegisteredForRemoteMessages.mockReturnValue(true);

  const operations: Array<"register" | "refresh"> = ["register", "refresh"];

  for (const operation of operations) {
    const pending = client.push[operation]();

    fixture.emit.token(`rotated-by-${operation}`);
    answer("stale");
    await pending;

    expect(client.push.get().endpoints).toEqual([
      {
        provider: "firebase",
        kind: "fcm-token",
        value: `rotated-by-${operation}`,
      },
    ]);
  }

  client.dispose();
});

test("an empty token is no endpoint, and a rotation to an empty token clears it", async () => {
  const { fixture, client } = await start();

  fixture.sdk.getToken.mockResolvedValueOnce("");
  await client.push.register();

  expect(client.push.get().status).toBe("ready");
  expect(client.push.get().endpoints).toEqual([]);

  await client.push.refresh();

  expect(client.push.get().endpoints).toHaveLength(1);

  fixture.emit.token("");

  expect(client.push.get().endpoints).toEqual([]);
  client.dispose();
});
