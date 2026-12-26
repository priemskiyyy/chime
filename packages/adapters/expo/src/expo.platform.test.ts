import { expect, test, vi } from "vitest";
import { z } from "zod";
import { Chime, notification } from "@priemskiyyy/chime";
import type { PlatformOS } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import { fakeExpo } from "src/fakeExpo.fixture";
import type { ExpoTaskManagerLike } from "src/types/ExpoTaskManagerLike";

const universal = (fake: ReturnType<typeof fakeExpo>, platform: PlatformOS) =>
  expo({
    sdk: fake.sdk,
    platform,
    push: { service: "native" },
    android: { channel: { id: "relay", name: "Relay" } },
  });

const unsupported: PlatformOS[] = ["windows", "macos", "web"];

test.each(unsupported)(
  "%s is not a notification platform and the message names expo",
  (platform) => {
    const fake = fakeExpo();

    expect(() => universal(fake, platform)).toThrowError(
      expect.objectContaining({
        code: "INVALID_CONFIGURATION",
        operation: "expo.platform",
      }),
    );
    expect(() => universal(fake, platform)).toThrowError(
      `expo supports iOS and Android, not ${platform}.`,
    );
    expect(fake.listeners()).toBe(0);
  },
);

test("the Android channel is created and used on Android only", async () => {
  const schema = { message: z.string() };

  const display = (
    client: Chime<typeof schema, ReturnType<typeof universal>>,
  ) =>
    client.display({
      id: "hello",
      type: "message",
      data: "hello",
      content: { title: "Hello" },
    });

  const android = fakeExpo();

  const onAndroid = new Chime({
    adapter: universal(android, "android"),
    schema,
  });

  await onAndroid.start();
  await display(onAndroid);

  expect(android.sdk.setNotificationChannelAsync).toHaveBeenCalledWith(
    "relay",
    { name: "Relay", importance: 5 },
  );
  expect(
    android.sdk.scheduleNotificationAsync.mock.lastCall?.[0].trigger,
  ).toEqual({ channelId: "relay" });
  onAndroid.dispose();

  const ios = fakeExpo();

  const onIos = new Chime({ adapter: universal(ios, "ios"), schema });

  await onIos.start();
  await display(onIos);

  expect(ios.sdk.setNotificationChannelAsync).not.toHaveBeenCalled();
  expect(ios.sdk.scheduleNotificationAsync.mock.lastCall?.[0].trigger).toBe(
    null,
  );
  onIos.dispose();
});

const importances: Array<{
  importance: "low" | "default" | "high";
  native: number;
}> = [
  { importance: "low", native: 4 },
  { importance: "default", native: 5 },
  { importance: "high", native: 6 },
];

test.each(importances)(
  "the Android channel is created with $importance importance",
  async ({ importance, native }) => {
    const fake = fakeExpo();

    const client = new Chime({
      adapter: expo({
        sdk: fake.sdk,
        platform: "android",
        push: { service: "native" },
        android: { channel: { id: "relay", name: "Relay", importance } },
      }),
      schema: {},
    });

    await client.start();

    expect(fake.sdk.setNotificationChannelAsync).toHaveBeenCalledWith("relay", {
      name: "Relay",
      importance: native,
    });
    client.dispose();
  },
);

test("a channel without importance is created with the default importance", async () => {
  const fake = fakeExpo();
  const client = new Chime({ adapter: universal(fake, "android"), schema: {} });

  await client.start();

  expect(fake.sdk.setNotificationChannelAsync).toHaveBeenCalledWith("relay", {
    name: "Relay",
    importance: 5,
  });
  client.dispose();
});

test("iOS ignores the channel importance", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
      android: { channel: { id: "relay", name: "Relay", importance: "high" } },
    }),
    schema: {},
  });

  await client.start();

  expect(fake.sdk.setNotificationChannelAsync).not.toHaveBeenCalled();
  client.dispose();
});

test("background actions need Android and a background task", () => {
  const fake = fakeExpo();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  const background = { manager, task: { id: "notifications" } };

  const schema = {
    message: notification({
      schema: z.string(),
      actions: { archive: { title: "Archive", execution: "background" } },
    }),
  };

  const adapter = (platform: PlatformOS, withTask: boolean) =>
    expo({
      sdk: fake.sdk,
      platform,
      push: { service: "native" },
      ...(withTask ? { background } : {}),
    });

  const refusal =
    'expo cannot run background actions, but "message" declares the action "archive"';

  for (const unsupported of [adapter("ios", true), adapter("android", false)]) {
    const build = () => new Chime({ adapter: unsupported, schema });

    expect(build).toThrow(
      expect.objectContaining({
        code: "INVALID_CONFIGURATION",
        operation: "schema.action",
      }),
    );
    expect(build).toThrow(refusal);
  }

  expect(
    () => new Chime({ adapter: adapter("android", true), schema }),
  ).not.toThrow();
});
