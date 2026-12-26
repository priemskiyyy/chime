import { Chime } from "@priemskiyyy/chime";
import { expect, test } from "vitest";
import { z } from "zod";

import { fakeNotifee, messages } from "src/fakeNotifee.fixture";
import { notifee } from "src/notifee";

test("iOS reads and writes the application badge through Notifee", async () => {
  const fake = fakeNotifee();

  const client = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: {},
  });

  await client.start();

  expect(await client.badge.refresh()).toEqual({ status: "ready", value: 0 });
  expect(await client.badge.set(2)).toEqual({ status: "ready", value: 2 });
  expect(fake.sdk.setBadgeCount).toHaveBeenCalledWith(2);
  client.dispose();
});

test("Android has no badge operation, port or native call", async () => {
  const fake = fakeNotifee();

  const adapter = notifee({
    sdk: fake.sdk,
    platform: "android",
    android: { channel: messages },
  });

  const client = new Chime({
    adapter,
    schema: { message: z.string() },
  });

  await client.start();

  expect(adapter.descriptor.operations).not.toContain("badge.read");
  expect(adapter.descriptor.operations).not.toContain("badge.set");
  expect(await client.badge.set(1)).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(await client.badge.refresh()).toMatchObject({ status: "failed" });
  expect(fake.sdk.setBadgeCount).not.toHaveBeenCalled();
  expect(fake.sdk.getBadgeCount).not.toHaveBeenCalled();
  client.dispose();
});
