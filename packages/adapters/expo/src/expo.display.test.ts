import { Chime, notification } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import {
  fakeExpo,
  fakeExpoNotification,
  fakeExpoPermissions,
} from "src/fakeExpo.fixture";
import { expect, test } from "vitest";
import { z } from "zod";

test("installs every declared action under the derived category before use and attaches it to every notification of that type", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "expo", project: { id: "project" } },
    }),
    schema: {
      plain: z.string(),
      message: notification({
        schema: z.string(),
        actions: {
          open: { title: "Open", execution: "foreground" },
          reply: {
            title: "Reply",
            execution: "foreground",
            input: z.string(),
            text: { placeholder: "Reply", submit: "Send" },
          },
        },
      }),
    },
  });

  await client.start();

  expect(fake.sdk.setNotificationCategoryAsync).toHaveBeenCalledTimes(1);
  expect(fake.sdk.setNotificationCategoryAsync).toHaveBeenCalledWith(
    "default.message",
    [
      {
        identifier: "open",
        buttonTitle: "Open",
        options: { opensAppToForeground: true },
      },
      {
        identifier: "reply",
        buttonTitle: "Reply",
        options: { opensAppToForeground: true },
        textInput: { submitButtonTitle: "Send", placeholder: "Reply" },
      },
    ],
  );

  await client.display({
    id: "local",
    type: "message",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(
    fake.sdk.scheduleNotificationAsync.mock.calls[0]?.[0].content
      .categoryIdentifier,
  ).toBe("default.message");

  await client.display({
    id: "plain",
    type: "plain",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(
    fake.sdk.scheduleNotificationAsync.mock.lastCall?.[0].content,
  ).not.toHaveProperty("categoryIdentifier");
  client.dispose();
});

test("schedules one-shot dates, scopes removal and reports unsupported grouping", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
      android: { channel: { id: "messages", name: "Messages" } },
    }),
    schema: { message: z.string() },
    now: () => 1000,
  });

  await client.start();
  await client.schedule({
    id: "reminder",
    type: "message",
    data: "later",
    content: { title: "Hello" },
    trigger: { at: 2000 },
  });

  expect(fake.sdk.setNotificationChannelAsync).toHaveBeenCalledWith(
    "messages",
    { name: "Messages", importance: 5 },
  );
  expect(fake.sdk.scheduleNotificationAsync.mock.calls[0]?.[0].trigger).toEqual(
    { type: "date", date: 2000, channelId: "messages" },
  );

  await client.scheduled.cancel("reminder");

  expect(fake.sdk.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
    'chime:1:["default","expo","reminder"]',
  );
  expect(
    await client.display({
      id: "grouped",
      type: "message",
      data: "hello",
      content: { title: "Hello" },
      ios: { thread: { id: "thread" } },
    }),
  ).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  client.dispose();
});

test("displayed and scheduled lists filter foreign IDs and badge rejection is explicit", async () => {
  const fake = fakeExpo();
  const owned = fakeExpoNotification('chime:1:["default","expo","owned"]');

  fake.sdk.getPresentedNotificationsAsync.mockResolvedValue([
    owned,
    fakeExpoNotification("foreign"),
  ]);
  fake.sdk.getAllScheduledNotificationsAsync.mockResolvedValue([owned.request]);

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
    }),
    schema: { message: z.string() },
  });

  await client.start();

  expect(await client.displayed.list()).toMatchObject({
    value: { refs: [{ id: "owned" }] },
  });
  expect(await client.scheduled.list()).toMatchObject({
    value: { refs: [{ id: "owned" }] },
  });
  await client.displayed.dismiss("owned");

  expect(fake.sdk.dismissNotificationAsync).toHaveBeenCalledWith(
    owned.request.identifier,
  );
  expect(await client.badge.refresh()).toEqual({ status: "ready", value: 0 });
  expect((await client.badge.set(3)).status).toBe("ready");
  fake.sdk.setBadgeCountAsync.mockResolvedValue(false);

  expect(await client.badge.set(4)).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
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
