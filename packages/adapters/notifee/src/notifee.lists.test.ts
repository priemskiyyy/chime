import { Chime, combine } from "@priemskiyyy/chime";
import type { DisplayedNotification } from "@notifee/react-native";
import type { TriggerNotification } from "@notifee/react-native";
import { expect, test } from "vitest";
import { z } from "zod";

import { fakeNotifee, messages } from "src/fakeNotifee.fixture";
import { fakeTransport } from "src/fakeTransport.fixture";
import { notifee } from "src/notifee";

const schema = { message: z.string() };

const parseTriggers: (text: string) => TriggerNotification[] = JSON.parse;
const parseDisplayed: (text: string) => DisplayedNotification[] = JSON.parse;

test("filters listings to owned IDs and keeps cancellation domains separate", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    namespace: "app",
    schema: {},
  });

  fake.sdk.getTriggerNotifications.mockResolvedValue([
    {
      notification: { id: 'chime:1:["app","notifee","owned"]' },
      trigger: { type: 0, timestamp: 2000 },
    },
    { notification: { id: "foreign" }, trigger: { type: 0, timestamp: 2000 } },
  ]);
  await chime.start();

  expect(await chime.scheduled.list()).toMatchObject({
    status: "ready",
    value: { refs: [{ id: "owned" }], completeness: "complete" },
  });
  await chime.scheduled.cancel("owned");
  await chime.displayed.dismiss("owned");

  expect(fake.sdk.cancelTriggerNotification).toHaveBeenCalledTimes(1);
  expect(fake.sdk.cancelDisplayedNotification).toHaveBeenCalledTimes(1);
  chime.dispose();
});

test("cancellation hands Notifee the minted native ID in the matching domain only", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    namespace: "app",
    schema,
  });

  await chime.start();
  await chime.scheduled.cancel("one");

  expect(fake.sdk.cancelTriggerNotification).toHaveBeenCalledWith(
    'chime:1:["app","notifee","one"]',
  );
  expect(fake.sdk.cancelDisplayedNotification).not.toHaveBeenCalled();
  await chime.displayed.dismiss("two");

  expect(fake.sdk.cancelDisplayedNotification).toHaveBeenCalledWith(
    'chime:1:["app","notifee","two"]',
  );
  expect(fake.sdk.cancelTriggerNotification).toHaveBeenCalledTimes(1);
  chime.dispose();
});

test("owned displayed notifications are listed and other IDs are ignored", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: {},
  });

  fake.sdk.getDisplayedNotifications.mockResolvedValue([
    {
      id: "owned",
      notification: { id: 'chime:1:["default","notifee","owned"]' },
      trigger: { type: 0, timestamp: 1000 },
    },
    { id: "foreign", notification: {}, trigger: { type: 0, timestamp: 1000 } },
    {
      id: "other",
      notification: { id: 'chime:1:["other","notifee","elsewhere"]' },
      trigger: { type: 0, timestamp: 1000 },
    },
    {
      id: "malformed",
      notification: { id: "chime:1:not json" },
      trigger: { type: 0, timestamp: 1000 },
    },
  ]);
  await chime.start();

  expect(await chime.displayed.list()).toMatchObject({
    value: { refs: [{ id: "owned" }], completeness: "complete" },
  });
  chime.dispose();
});

test("an entry Notifee reports without its notification does not fail the whole listing", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: {},
  });

  fake.sdk.getTriggerNotifications.mockResolvedValue(
    parseTriggers(
      JSON.stringify([
        { trigger: { type: 0, timestamp: 2000 } },
        {
          notification: { id: 'chime:1:["default","notifee","owned"]' },
          trigger: { type: 0, timestamp: 2000 },
        },
      ]),
    ),
  );
  fake.sdk.getDisplayedNotifications.mockResolvedValue(
    parseDisplayed(JSON.stringify([{ id: "system" }])),
  );
  await chime.start();

  expect(await chime.scheduled.list()).toMatchObject({
    status: "ready",
    value: { refs: [{ id: "owned" }] },
  });
  expect(await chime.displayed.list()).toMatchObject({
    status: "ready",
    value: { refs: [] },
  });
  chime.dispose();
});

test("paired with a transport, references carry the combined owner and the standalone ones are foreign", async () => {
  const fake = fakeNotifee();

  const adapter = combine({
    transport: fakeTransport(),
    presenter: notifee({ sdk: fake.sdk, platform: "ios" }),
  });

  const chime = new Chime({ adapter, namespace: "app", schema });

  fake.sdk.getTriggerNotifications.mockResolvedValue([
    {
      notification: { id: 'chime:1:["app","fcm+notifee","paired"]' },
      trigger: { type: 0, timestamp: 2000 },
    },
    {
      notification: { id: 'chime:1:["app","notifee","standalone"]' },
      trigger: { type: 0, timestamp: 2000 },
    },
  ]);
  await chime.start();

  expect(await chime.scheduled.list()).toMatchObject({
    value: { refs: [{ id: "paired", owner: "fcm+notifee" }] },
  });
  expect(
    (
      await chime.display({
        type: "message",
        id: "one",
        data: "hello",
        content: { title: "Hello" },
      })
    ).status,
  ).toBe("submitted");
  expect(fake.sdk.displayNotification.mock.calls[0]?.[0].id).toBe(
    'chime:1:["app","fcm+notifee","one"]',
  );
  chime.dispose();
});
