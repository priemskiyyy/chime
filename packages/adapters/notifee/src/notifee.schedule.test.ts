import { Chime, notification } from "@priemskiyyy/chime";
import type { LocalNotificationRequest } from "@priemskiyyy/chime";
import { expect, test } from "vitest";
import { z } from "zod";

import { fakeNotifee } from "src/fakeNotifee.fixture";
import { notifee } from "src/notifee";

const messages = { id: "messages", name: "Messages" };
const schema = { message: z.string() };

const later = (
  at: number,
): LocalNotificationRequest<typeof schema> & {
  trigger: { at: number };
} => ({
  type: "message",
  id: "later",
  data: "hello",
  content: { body: "Later" },
  trigger: { at },
});

test("a schedule becomes one timestamp trigger without an alarm or repeat", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
    now: () => 1000,
  });

  await chime.start();

  const result = await chime.schedule(later(2000));

  expect(result.status).toBe("submitted");
  expect(fake.sdk.createTriggerNotification.mock.calls[0]?.[1]).toEqual({
    type: 0,
    timestamp: 2000,
  });
  expect(fake.sdk.displayNotification).not.toHaveBeenCalled();
  chime.dispose();
});

test("the trigger is an absolute instant, whatever the device time zone", async () => {
  const fake = fakeNotifee();
  const at = Date.UTC(2031, 5, 15, 23, 59, 59, 500);

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema,
    now: () => 1000,
  });

  await chime.start();
  await chime.schedule(later(at));

  expect(fake.sdk.createTriggerNotification.mock.calls[0]?.[1]).toEqual({
    type: 0,
    timestamp: at,
  });
  chime.dispose();
});

test("the scheduled notification keeps the ID, envelope and actions of an immediate one", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    namespace: "app",
    schema: {
      message: notification({
        schema: z.string(),
        actions: { read: { title: "Read", execution: "background" } },
      }),
    },
    now: () => 1000,
  });

  await chime.start();
  await chime.schedule({
    type: "message",
    id: "later",
    data: "hello",
    content: { body: "Later" },
    trigger: { at: 2000 },
  });

  const scheduled = fake.sdk.createTriggerNotification.mock.calls[0]?.[0];

  expect(scheduled).toMatchObject({
    id: 'chime:1:["app","notifee","later"]',
    body: "Later",
    android: { actions: [{ title: "Read", pressAction: { id: "read" } }] },
  });
  expect(JSON.parse(String(scheduled?.data?.chime))).toMatchObject({
    type: "message",
    data: "hello",
  });
  chime.dispose();
});

test("Notifee refusing a trigger fails the call without leaking its message", async () => {
  const fake = fakeNotifee();

  fake.sdk.createTriggerNotification.mockImplementation(() => {
    throw new Error("'trigger.timestamp' date must be in the future.");
  });

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
    now: () => 1000,
  });

  await chime.start();

  const result = await chime.schedule(later(2000));

  expect(result.status).not.toBe("submitted");
  expect(JSON.stringify(result)).not.toContain("must be in the future");
  chime.dispose();
});
