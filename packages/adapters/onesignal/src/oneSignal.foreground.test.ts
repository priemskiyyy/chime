import { expect, test } from "vitest";
import { z } from "zod";
import type { OSNotification } from "react-native-onesignal";
import { Chime } from "@priemskiyyy/chime";
import { fakeOneSignal } from "src/fakeOneSignal.fixture";
import { oneSignal } from "src/oneSignal";

test("suppresses or displays the original object exactly once", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
    foreground: () => ({ action: "present" }),
  });

  await client.start();

  const event = fake.foreground();

  expect(event.preventDefault).toHaveBeenCalledOnce();
  expect(fake.notification.display).toHaveBeenCalledOnce();
  client.dispose();
  fake.foreground();

  expect(fake.notification.display).toHaveBeenCalledOnce();

  for (const call of fake.sdk.Notifications.addEventListener.mock.calls) {
    expect(fake.sdk.Notifications.removeEventListener).toHaveBeenCalledWith(
      ...call,
    );
  }
});

test("unrecognized events delegate and suppressed events never display", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "android" }),
    schema: { message: z.string() },
    foreground: () => ({ action: "suppress" }),
  });

  await client.start();

  expect(fake.foreground().preventDefault).toHaveBeenCalledOnce();
  expect(fake.notification.display).not.toHaveBeenCalled();

  fake.notification.additionalData = {};

  expect(fake.foreground().preventDefault).not.toHaveBeenCalled();
  client.dispose();
});

test.each<[string, (target: OSNotification) => void]>([
  [
    "no additional data",
    (target) => {
      delete target.additionalData;
    },
  ],
  [
    "additional data without a chime key",
    (target) => {
      target.additionalData = {};
    },
  ],
  [
    "a chime value that is not a string",
    (target) => {
      target.additionalData = { chime: { v: 1 } };
    },
  ],
])(
  "%s is not Chime's, so OneSignal's default applies",
  async (_name, change) => {
    const fake = fakeOneSignal();

    const client = new Chime({
      adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
      schema: { message: z.string() },
      foreground: () => ({ action: "suppress" }),
    });

    const unrecognized: string[] = [];

    client.events.on("unrecognized", ({ reason }) => unrecognized.push(reason));
    change(fake.notification);
    await client.start();

    expect(fake.foreground().preventDefault).not.toHaveBeenCalled();
    expect(fake.notification.display).not.toHaveBeenCalled();
    expect(unrecognized).toEqual(["missing-envelope"]);
    client.dispose();
  },
);

test("a delegating policy leaves OneSignal's own default untouched", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
    foreground: () => ({ action: "delegate" }),
  });

  await client.start();

  expect(fake.foreground().preventDefault).not.toHaveBeenCalled();
  expect(fake.notification.display).not.toHaveBeenCalled();
  client.dispose();
});

test("an asynchronous policy cannot hold the original, so it is suppressed and never shown later", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
    // @ts-expect-error -- the policy is synchronous, a promise is a misuse the core suppresses.
    foreground: async () => ({ action: "present" }),
  });

  await client.start();

  expect(fake.foreground().preventDefault).toHaveBeenCalledOnce();
  await fake.settle();

  expect(fake.notification.display).not.toHaveBeenCalled();
  client.dispose();
});

test("a payload that fails validation is suppressed and reported, not displayed", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.number() },
    foreground: () => ({ action: "present" }),
  });

  const invalid: string[] = [];

  client.events.on("invalid", ({ error }) => invalid.push(error.code));
  await client.start();

  expect(fake.foreground().preventDefault).toHaveBeenCalledOnce();
  expect(fake.notification.display).not.toHaveBeenCalled();
  expect(invalid).toEqual(["INVALID_PAYLOAD"]);
  client.dispose();
});

test("the policy sees OneSignal's original as provider controlled and the event carries it as native", async () => {
  const fake = fakeOneSignal();
  const presentations: string[] = [];

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
    foreground: (_notification, { presentation }) => {
      presentations.push(presentation);

      return { action: "delegate" };
    },
  });

  const received: Array<{ native: OSNotification; origin: string }> = [];

  client.events.on("received", ({ native, origin }) =>
    received.push({ native, origin }),
  );
  await client.start();
  fake.foreground();

  expect(presentations).toEqual(["provider-controlled"]);
  expect(received).toEqual([{ native: fake.notification, origin: "remote" }]);
  client.dispose();
});

test("title, subtitle and body travel as content, and absent fields stay absent", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
  });

  const contents: Array<Record<string, string>> = [];

  client.events.on("received", ({ notification }) =>
    contents.push({ ...notification.content }),
  );
  await client.start();
  fake.foreground();
  fake.notification.subtitle = "Sub";
  fake.foreground();
  delete fake.notification.title;
  fake.foreground();

  expect(contents).toEqual([
    { title: "Hello", body: "World" },
    { title: "Hello", subtitle: "Sub", body: "World" },
    { subtitle: "Sub", body: "World" },
  ]);
  client.dispose();
});

test("native nulls for the title and body are dropped like absent fields", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "android" }),
    schema: { message: z.string() },
  });

  const contents: Array<Record<string, string>> = [];

  client.events.on("received", ({ notification }) =>
    contents.push({ ...notification.content }),
  );
  await client.start();
  fake.nullify(fake.notification, "title");
  fake.foreground();
  fake.nullify(fake.notification, "body");
  fake.foreground();

  expect(contents).toEqual([{ body: "World" }, {}]);
  client.dispose();
});

test("a policy that disposes the runtime hands the original back to OneSignal untouched", async () => {
  const fake = fakeOneSignal();
  const hooks = { dispose: () => {} };

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
    foreground: () => {
      hooks.dispose();

      return { action: "present" };
    },
  });

  hooks.dispose = () => client.dispose();
  await client.start();

  const event = fake.foreground();

  expect(event.preventDefault).not.toHaveBeenCalled();
  expect(fake.notification.display).not.toHaveBeenCalled();
});

test("a display that throws is reported instead of escaping into OneSignal's dispatcher", async () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
    foreground: () => ({ action: "present" }),
  });

  const errors: Array<{ code: string; operation: string; outcome: string }> =
    [];

  client.events.on("error", ({ error: { code, operation, outcome } }) =>
    errors.push({ code, operation, outcome }),
  );
  fake.display.mockImplementation(() => {
    throw new Error("bridge is gone");
  });
  await client.start();

  expect(() => fake.foreground()).not.toThrow();
  expect(errors).toEqual([
    {
      code: "NATIVE_REJECTION",
      operation: "onesignal.foreground.display",
      outcome: "unknown",
    },
  ]);
  client.dispose();
});
