import { expect, test } from "vitest";
import { z } from "zod";
import { Chime, ChimeError } from "@priemskiyyy/chime";
import type { PlatformOS } from "@priemskiyyy/chime";

import { fakeFirebase } from "src/fakeFirebase.fixture";
import { firebase } from "src/firebase";

const ENVELOPE = '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}';

const create = (platform: "ios" | "android" = "ios") => {
  const fixture = fakeFirebase();

  const client = new Chime({
    adapter: firebase({ ...fixture, platform }),
    schema: { message: z.string() },
  });

  return { fixture, client };
};

test("creating the adapter calls nothing on the SDK", () => {
  const fixture = fakeFirebase();

  firebase({ ...fixture, platform: "ios" });

  for (const call of Object.values(fixture.sdk)) {
    expect(call).not.toHaveBeenCalled();
  }

  expect(fixture.listeners()).toBe(0);
});

test.each<PlatformOS>(["windows", "macos", "web"])(
  "%s is refused at construction before any SDK call, naming firebase",
  (platform) => {
    const fixture = fakeFirebase();

    try {
      firebase({ ...fixture, platform });
    } catch (error) {
      expect(error).toBeInstanceOf(ChimeError);
      expect(error).toMatchObject({
        code: "INVALID_CONFIGURATION",
        operation: "firebase.platform",
      });
      expect(String(error)).toContain(
        `firebase supports iOS and Android, not ${platform}`,
      );

      for (const call of Object.values(fixture.sdk)) {
        expect(call).not.toHaveBeenCalled();
      }

      return;
    }

    expect.unreachable("construction did not throw");
  },
);

test.each<PlatformOS>(["ios", "android"])(
  "%s is accepted as React Native's Platform.OS reports it",
  (platform) => {
    const { operations } = firebase({
      ...fakeFirebase(),
      platform,
    }).descriptor;

    expect(operations.includes("permission.request")).toBe(platform === "ios");
  },
);

test("starting subscribes to messages, rotation and opens, and registers nothing", async () => {
  const { fixture, client } = create();

  await client.start();

  expect(fixture.listeners()).toBe(3);
  expect(fixture.sdk.getToken).not.toHaveBeenCalled();
  expect(fixture.sdk.registerDeviceForRemoteMessages).not.toHaveBeenCalled();
  expect(fixture.sdk.setBackgroundMessageHandler).not.toHaveBeenCalled();
  client.dispose();

  expect(fixture.listeners()).toBe(0);
});

test("callbacks the SDK retained are ignored after disposal", async () => {
  const { fixture, client } = create();

  await client.start();
  await client.push.register();
  client.dispose();
  fixture.emit.token("late");
  fixture.emit.message({ messageId: "late", data: { chime: ENVELOPE } });
  fixture.emit.open({ messageId: "late", data: { chime: ENVELOPE } });

  expect(client.push.get().endpoints[0]?.value).toBe("fcm-token");
  expect(client.interactions.get()).toHaveLength(0);
  expect(fixture.listeners()).toBe(0);
});

test("one Messaging instance serves one Chime at a time", async () => {
  const fixture = fakeFirebase();

  const first = new Chime({
    adapter: firebase({ ...fixture, platform: "ios" }),
    schema: {},
  });

  const second = new Chime({
    adapter: firebase({ ...fixture, platform: "ios" }),
    schema: {},
  });

  await first.start();

  expect(await second.start()).toMatchObject({
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  });
  first.dispose();

  const third = new Chime({
    adapter: firebase({ ...fixture, platform: "ios" }),
    schema: {},
  });

  expect(await third.start()).toEqual({ status: "active" });
  second.dispose();
  third.dispose();
});

test("disposal inside the message subscription releases it and subscribes to nothing else", async () => {
  const { fixture, client } = create();
  let subscribed = 0;

  fixture.sdk.onMessage.mockImplementation(() => {
    subscribed += 1;
    client.dispose();

    return () => {
      subscribed -= 1;
    };
  });

  await client.start();

  expect(subscribed).toBe(0);
  expect(fixture.sdk.onTokenRefresh).not.toHaveBeenCalled();
  expect(fixture.sdk.onNotificationOpenedApp).not.toHaveBeenCalled();
  expect(fixture.sdk.getInitialNotification).not.toHaveBeenCalled();
});

test("disposal inside the rotation subscription releases both and installs no open listener", async () => {
  const { fixture, client } = create();
  let subscribed = 0;

  fixture.sdk.onTokenRefresh.mockImplementation(() => {
    subscribed += 1;
    client.dispose();

    return () => {
      subscribed -= 1;
    };
  });

  await client.start();

  expect(subscribed).toBe(0);
  expect(fixture.listeners()).toBe(0);
  expect(fixture.sdk.onNotificationOpenedApp).not.toHaveBeenCalled();
  expect(fixture.sdk.getInitialNotification).not.toHaveBeenCalled();
});

test("disposal inside the open subscription releases all three and reads no initial notification", async () => {
  const { fixture, client } = create();
  let subscribed = 0;

  fixture.sdk.onNotificationOpenedApp.mockImplementation(() => {
    subscribed += 1;
    client.dispose();

    return () => {
      subscribed -= 1;
    };
  });

  await client.start();

  expect(subscribed).toBe(0);
  expect(fixture.listeners()).toBe(0);
  expect(fixture.sdk.getInitialNotification).not.toHaveBeenCalled();
});

test("a subscription the SDK refuses releases the ones already installed", async () => {
  const { fixture, client } = create();

  fixture.sdk.onTokenRefresh.mockImplementation(() => {
    throw new Error("native module is not linked");
  });

  expect(await client.start()).toMatchObject({ status: "failed" });
  expect(fixture.listeners()).toBe(0);
  client.dispose();
});
