import { Chime, ChimeError } from "@priemskiyyy/chime";
import type { PlatformOS } from "@priemskiyyy/chime";
import { expect, test } from "vitest";
import { z } from "zod";

import { fakeNotifee } from "src/fakeNotifee.fixture";
import { notifee } from "src/notifee";

const messages = { id: "messages", name: "Messages" };
const schema = { message: z.string() };

const unsupported: PlatformOS[] = ["windows", "web", "macos"];

test("a platform other than ios and android throws a configuration error that names notifee", () => {
  for (const platform of unsupported) {
    const fake = fakeNotifee();

    let thrown: unknown;

    try {
      notifee({ sdk: fake.sdk, platform });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ChimeError);
    expect(thrown).toMatchObject({
      code: "INVALID_CONFIGURATION",
      operation: "notifee.platform",
    });
    expect(thrown instanceof ChimeError && thrown.message).toContain(
      `notifee supports iOS and Android, not ${platform}`,
    );

    for (const method of Object.values(fake.sdk)) {
      expect(method).not.toHaveBeenCalled();
    }
  }
});

test("Platform.OS builds the adapter for either platform with the same options", () => {
  const fake = fakeNotifee();
  const platforms: PlatformOS[] = ["ios", "android"];

  const resolved = platforms.map((platform) =>
    notifee({
      sdk: fake.sdk,
      platform,
      android: { channel: messages },
    }).descriptor.operations.filter(
      (operation) =>
        operation === "badge.read" || operation === "settings.open",
    ),
  );

  expect(resolved).toEqual([["badge.read"], ["settings.open"]]);
});

test("android options are ignored on iOS", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "ios",
      android: { channel: messages },
    }),
    schema,
  });

  await chime.start();

  expect(fake.sdk.createChannel).not.toHaveBeenCalled();

  const result = await chime.display({
    type: "message",
    id: "one",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(result.status).toBe("submitted");
  expect(
    fake.sdk.displayNotification.mock.calls[0]?.[0].android,
  ).not.toHaveProperty("channelId");
  chime.dispose();
});

test("the same android options create the channel on Android", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  await chime.start();

  expect(fake.sdk.createChannel).toHaveBeenCalledTimes(1);
  expect(fake.sdk.setNotificationCategories).not.toHaveBeenCalled();
  chime.dispose();
});

const importances: Array<{
  importance: "low" | "default" | "high";
  native: number;
}> = [
  { importance: "low", native: 2 },
  { importance: "default", native: 3 },
  { importance: "high", native: 4 },
];

test.each(importances)(
  "the Android channel is created with $importance importance",
  async ({ importance, native }) => {
    const fake = fakeNotifee();

    const chime = new Chime({
      adapter: notifee({
        sdk: fake.sdk,
        platform: "android",
        android: { channel: { ...messages, importance } },
      }),
      schema,
    });

    await chime.start();

    expect(fake.sdk.createChannel).toHaveBeenCalledWith({
      id: "messages",
      name: "Messages",
      importance: native,
    });
    chime.dispose();
  },
);

test("a channel without importance is created with the default importance", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  await chime.start();

  expect(fake.sdk.createChannel).toHaveBeenCalledWith({
    id: "messages",
    name: "Messages",
    importance: 3,
  });
  chime.dispose();
});

test("iOS ignores the channel importance", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "ios",
      android: { channel: { ...messages, importance: "high" } },
    }),
    schema,
  });

  await chime.start();

  expect(fake.sdk.createChannel).not.toHaveBeenCalled();
  chime.dispose();
});

test("Android without a default channel fails at construction and says how to pass one", () => {
  const fake = fakeNotifee();
  const build = () => notifee({ sdk: fake.sdk, platform: "android" });

  expect(build).toThrow(
    expect.objectContaining({
      code: "INVALID_CONFIGURATION",
      operation: "notifee.channel",
    }),
  );
  expect(build).toThrow("pass android.channel ({ id, name })");
  expect(() => notifee({ sdk: fake.sdk, platform: "ios" })).not.toThrow();

  for (const method of Object.values(fake.sdk)) {
    expect(method).not.toHaveBeenCalled();
  }
});
