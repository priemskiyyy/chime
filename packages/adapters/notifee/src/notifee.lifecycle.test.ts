import { Chime } from "@priemskiyyy/chime";
import { expect, test } from "vitest";
import { z } from "zod";

import { fakeNotifee } from "src/fakeNotifee.fixture";
import { notifee } from "src/notifee";

const schema = { message: z.string() };
const messages = { id: "messages", name: "Messages" };

test("one Notifee module belongs to one running Chime at a time", async () => {
  const fake = fakeNotifee();

  const adapter = notifee({
    sdk: fake.sdk,
    platform: "android",
    android: { channel: messages },
  });

  expect(adapter.descriptor.resources).toEqual([
    { key: fake.sdk, name: "chime.notifications" },
  ]);

  const first = new Chime({ adapter, schema });
  const second = new Chime({ adapter, schema });

  expect(await first.start()).toEqual({ status: "active" });
  expect(await second.start()).toMatchObject({
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  });
  first.dispose();

  const third = new Chime({ adapter, schema });

  expect(await third.start()).toEqual({ status: "active" });
  third.dispose();
  second.dispose();
});

test("disposal while the channel is being created leaves no listener and no error", async () => {
  const fake = fakeNotifee();
  let release: () => void = () => undefined;

  fake.sdk.createChannel.mockImplementation(
    () =>
      new Promise((resolve) => {
        release = () => resolve("messages");
      }),
  );

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  const started = chime.start();

  expect(fake.listeners()).toBe(1);
  chime.dispose();
  release();

  expect(await started).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(fake.listeners()).toBe(0);
});

test("a failing channel creation fails startup and releases the listener", async () => {
  const fake = fakeNotifee();

  fake.sdk.createChannel.mockRejectedValue(new Error("invalid channel"));

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  expect(await chime.start()).toMatchObject({ status: "failed" });
  expect(fake.listeners()).toBe(0);
  chime.dispose();
});

test("a native callback retained from before disposal is dropped", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  const observed: string[] = [];

  chime.events.on("received", () => observed.push("received"));
  await chime.start();

  const retained = fake.sdk.onForegroundEvent.mock.calls[0]?.[0];

  chime.dispose();
  retained?.({
    type: 3,
    detail: {
      notification: {
        id: "remote",
        data: {
          chime: '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}',
        },
      },
    },
  });

  expect(observed).toEqual([]);
  expect(fake.listeners()).toBe(0);
});
