import { expect, test } from "vitest";
import { z } from "zod";
import { Chime, notification } from "@priemskiyyy/chime";
import type { PlatformOS } from "@priemskiyyy/chime";
import { fakeOneSignal } from "src/fakeOneSignal.fixture";
import { oneSignal } from "src/oneSignal";

test("creating the adapter calls nothing on the SDK", () => {
  const fake = fakeOneSignal();

  oneSignal({ sdk: fake.sdk, platform: "ios" });

  expect(fake.listeners()).toBe(0);
  expect(fake.sdk.Notifications.addEventListener).not.toHaveBeenCalled();
  expect(fake.sdk.Notifications.canRequestPermission).not.toHaveBeenCalled();
  expect(fake.sdk.User.pushSubscription.getIdAsync).not.toHaveBeenCalled();
});

test.each<PlatformOS>(["windows", "web", "macos"])(
  "%s is refused at construction, naming oneSignal",
  (platform) => {
    const fake = fakeOneSignal();
    const create = () => oneSignal({ sdk: fake.sdk, platform });

    expect(create).toThrow(
      expect.objectContaining({
        code: "INVALID_CONFIGURATION",
        operation: "oneSignal.platform",
      }),
    );
    expect(create).toThrow(
      `oneSignal supports iOS and Android, not ${platform}`,
    );
    expect(fake.sdk.Notifications.addEventListener).not.toHaveBeenCalled();
  },
);

test("the descriptor claims only what OneSignal owns", () => {
  const fake = fakeOneSignal();
  const { descriptor, native } = oneSignal({ sdk: fake.sdk, platform: "ios" });

  expect(native).toBe(fake.sdk);
  expect(descriptor).toMatchObject({
    id: "onesignal",
    operations: [
      "permission.read",
      "permission.request",
      "push.register",
      "push.refresh",
    ],
    actions: { foreground: true, background: false, text: false },
  });
  expect(descriptor.resources).toEqual([
    { key: fake.sdk.Notifications, name: "chime.notifications" },
    { key: fake.sdk.User.pushSubscription, name: "chime.subscription" },
  ]);
});

test("discovery preserves opt-out and never invents local presentation capabilities", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "android" }),
    schema: { message: z.string() },
  });

  await client.start();

  expect(fake.sdk.User.pushSubscription.getIdAsync).not.toHaveBeenCalled();
  expect(fake.sdk.Notifications.requestPermission).not.toHaveBeenCalled();

  await client.push.register();

  expect(client.push.get()).toMatchObject({
    subscription: "opted-out",
    endpoints: [
      { provider: "onesignal", kind: "subscription-id", value: "subscription" },
      { provider: "onesignal", kind: "native-token", value: "native-token" },
    ],
  });
  expect(
    await client.display({
      type: "message",
      id: "local",
      data: "hello",
      content: { title: "Hello" },
    }),
  ).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(await client.registerBackgroundHandler(() => undefined)).toMatchObject(
    { status: "failed", error: { code: "UNSUPPORTED_OPERATION" } },
  );
  await client.permissions.request();

  expect(fake.sdk.Notifications.requestPermission).toHaveBeenCalledWith(false);
  client.dispose();
});

test("the runtime exposes exactly the operations OneSignal owns", () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
  });

  expect(client.operations).toEqual([
    "permission.read",
    "permission.request",
    "push.register",
    "push.refresh",
  ]);
  client.dispose();
});

test.each([
  [
    "a background action",
    notification({
      schema: z.string(),
      actions: { read: { title: "Read", execution: "background" } },
    }),
    'onesignal cannot run background actions, but "message" declares the action "read"',
  ],
  [
    "a text input action",
    notification({
      schema: z.string(),
      actions: {
        reply: {
          title: "Reply",
          execution: "foreground",
          input: z.string(),
          text: { placeholder: "Reply", submit: "Send" },
        },
      },
    }),
    'onesignal cannot take text input, but "message" declares the action "reply"',
  ],
])(
  "a schema with %s is refused at construction",
  (_name, definition, message) => {
    const fake = fakeOneSignal();

    const build = () =>
      new Chime({
        adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
        schema: { message: definition },
      });

    expect(build).toThrow(
      expect.objectContaining({
        code: "INVALID_CONFIGURATION",
        operation: "schema.action",
      }),
    );
    expect(build).toThrow(message);
    expect(fake.sdk.Notifications.addEventListener).not.toHaveBeenCalled();
  },
);

test("two runtimes cannot own the same OneSignal module at once", async () => {
  const fake = fakeOneSignal();

  const create = () =>
    new Chime({
      adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
      schema: { message: z.string() },
    });

  const first = create();

  await first.start();

  const second = create();

  expect(await second.start()).toMatchObject({
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  });

  first.dispose();
  second.dispose();

  const third = create();

  expect(await third.start()).toEqual({ status: "active" });
  third.dispose();
  expect(fake.listeners()).toBe(0);
});
