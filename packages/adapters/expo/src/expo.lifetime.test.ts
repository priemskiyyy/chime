import { expect, test, vi } from "vitest";
import { z } from "zod";
import { Chime } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import {
  fakeExpo,
  fakeExpoContext,
  fakeExpoNotification,
} from "src/fakeExpo.fixture";

const ios = (fake: ReturnType<typeof fakeExpo>) =>
  expo({ sdk: fake.sdk, platform: "ios", push: { service: "native" } });

test("creating the adapter calls nothing on the SDK", () => {
  const fake = fakeExpo();

  ios(fake);

  for (const call of Object.values(fake.sdk)) {
    if (typeof call === "function") {
      expect(call).not.toHaveBeenCalled();
    }
  }

  expect(fake.listeners()).toBe(0);
});

test("disposal during any installation step removes what was installed and installs nothing further", () => {
  const steps: Array<
    | "addNotificationResponseReceivedListener"
    | "addNotificationReceivedListener"
    | "addPushTokenListener"
  > = [
    "addNotificationResponseReceivedListener",
    "addNotificationReceivedListener",
    "addPushTokenListener",
  ];

  for (const [index, step] of steps.entries()) {
    const fake = fakeExpo();
    const subject = fakeExpoContext();
    const remove = vi.fn(() => undefined);

    fake.sdk[step].mockImplementation(() => {
      subject.dispose();

      return { remove };
    });
    ios(fake).acquire(subject.context);

    expect(remove).toHaveBeenCalledTimes(1);

    const later = steps.slice(index + 1);

    for (const skipped of later) {
      expect(fake.sdk[skipped]).not.toHaveBeenCalled();
    }

    expect(fake.sdk.setNotificationHandler).not.toHaveBeenCalled();
  }
});

test("disposal while the foreground handler is being installed removes it again", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();

  fake.sdk.setNotificationHandler.mockImplementationOnce(() => {
    subject.dispose();
  });

  const connection = ios(fake).acquire(subject.context);

  await connection.ready;

  expect(fake.sdk.setNotificationHandler).toHaveBeenCalledTimes(2);
  expect(fake.sdk.setNotificationHandler).toHaveBeenLastCalledWith(null);
  expect(fake.listeners()).toBe(0);
  expect(fake.sdk.setNotificationCategoryAsync).not.toHaveBeenCalled();
});

test("an SDK that throws while listening releases every listener acquired before it", () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();

  fake.sdk.addPushTokenListener.mockImplementation(() => {
    throw new Error("module unavailable");
  });

  expect(() => ios(fake).acquire(subject.context)).toThrow(
    "module unavailable",
  );

  subject.dispose();

  expect(fake.listeners()).toBe(0);
  expect(fake.sdk.setNotificationHandler).not.toHaveBeenCalled();
});

test("disposal during channel creation skips the remaining native setup", async () => {
  const fake = fakeExpo();

  const subject = fakeExpoContext({
    definitions: new Map([
      [
        "message",
        {
          type: "message",
          actions: [{ id: "open", title: "Open", execution: "foreground" }],
          ios: { category: { id: "app.message" } },
        },
      ],
    ]),
  });

  fake.sdk.setNotificationChannelAsync.mockImplementationOnce(async () => {
    subject.dispose();

    return null;
  });

  const connection = expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    android: { channel: { id: "messages", name: "Messages" } },
  }).acquire(subject.context);

  await connection.ready;

  expect(fake.sdk.setNotificationChannelAsync).toHaveBeenCalledTimes(1);
  expect(fake.sdk.setNotificationCategoryAsync).not.toHaveBeenCalled();
});

test("native references are minted and decoded under the owner the runtime assigns", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext({ owner: "expo+other" });

  fake.sdk.getPresentedNotificationsAsync.mockResolvedValue([
    fakeExpoNotification('chime:1:["app","expo+other","mine"]'),
    fakeExpoNotification('chime:1:["app","expo","unrelated"]'),
  ]);
  fake.sdk.getAllScheduledNotificationsAsync.mockResolvedValue([
    fakeExpoNotification('chime:1:["app","expo+other","later"]').request,
    fakeExpoNotification('chime:1:["other","expo+other","foreign"]').request,
  ]);

  const connection = ios(fake).acquire(subject.context);

  expect(await connection.ports.displayed?.list()).toEqual({
    refs: [
      {
        namespace: "app",
        owner: "expo+other",
        id: "mine",
        native: { id: 'chime:1:["app","expo+other","mine"]' },
      },
    ],
    completeness: "complete",
  });
  expect(await connection.ports.scheduled?.list()).toMatchObject({
    refs: [{ owner: "expo+other", id: "later" }],
  });

  fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
    fakeExpoNotification('chime:1:["app","expo+other","mine"]'),
  );
  fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
    fakeExpoNotification('chime:1:["app","expo","unrelated"]'),
  );

  expect(
    subject.sink.foreground.mock.calls.map(([event]) => [
      event.origin,
      event.ref?.owner ?? null,
    ]),
  ).toEqual([
    ["local", "expo+other"],
    ["remote", null],
  ]);
  subject.dispose();
});

test("a rejected channel creation fails startup and releases everything installed", async () => {
  const fake = fakeExpo();

  fake.sdk.setNotificationChannelAsync.mockRejectedValueOnce(
    new Error("channel refused"),
  );

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
      android: { channel: { id: "messages", name: "Messages" } },
    }),
    schema: { message: z.string() },
  });

  expect(await client.start()).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION" },
  });
  expect(fake.listeners()).toBe(0);
  expect(fake.sdk.setNotificationHandler).toHaveBeenLastCalledWith(null);
  client.dispose();
});

test("one SDK belongs to one running Chime, and the next may take it over after disposal", async () => {
  const fake = fakeExpo();

  const adapter = expo({
    sdk: fake.sdk,
    platform: "ios",
    push: { service: "native" },
  });

  const first = new Chime({ adapter, schema: {} });
  const second = new Chime({ adapter, schema: {} });

  expect((await first.start()).status).toBe("active");
  expect(await second.start()).toMatchObject({
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  });
  first.dispose();

  expect(fake.listeners()).toBe(0);

  const third = new Chime({ adapter, schema: {} });

  expect((await third.start()).status).toBe("active");
  expect(fake.listeners()).toBe(3);
  third.dispose();
  second.dispose();

  expect(fake.listeners()).toBe(0);
});
