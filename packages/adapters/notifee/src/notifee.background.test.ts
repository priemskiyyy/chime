import { Chime, notification } from "@priemskiyyy/chime";
import { expect, test } from "vitest";
import { z } from "zod";

import { connect } from "src/connect.fixture";
import { fakeNotifee, messages, remote } from "src/fakeNotifee.fixture";
import { notifee } from "src/notifee";

const schema = {
  message: notification({
    schema: z.string(),
    actions: { read: { title: "Read", execution: "background" } },
  }),
};

test("routes declared background actions even through the foreground listener", async () => {
  const fake = fakeNotifee();

  const client = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  const seen: string[] = [];

  await client.registerBackgroundHandler((event) => {
    seen.push(event.kind);
  });
  fake.sdk.onForegroundEvent.mock.calls[0]?.[0]({
    type: 2,
    detail: {
      notification: {
        id: "remote",
        data: {
          chime: '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}',
        },
      },
      pressAction: { id: "read" },
    },
  });

  expect(seen).toEqual(["action"]);
  client.dispose();
});

test("the background handler runs a declared action and a delivery, and the delivery is observed as headless", async () => {
  const fake = fakeNotifee();

  const client = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  const seen: string[] = [];
  const executions: string[] = [];

  client.events.on("received", ({ execution }) => {
    executions.push(JSON.stringify(execution));
  });
  client.events.on("interaction", () => {
    executions.push("interaction");
  });
  await client.registerBackgroundHandler((event) => {
    seen.push(event.kind);
  });
  await fake.background({
    type: 2,
    detail: {
      notification: remote("remote", "one"),
      pressAction: { id: "read" },
    },
  });
  await fake.background({
    type: 3,
    detail: { notification: remote("other", "two") },
  });

  expect(seen).toEqual(["action", "received"]);
  expect(executions).toEqual([
    "interaction",
    '{"runtime":"headless","visibility":"unknown"}',
  ]);
  client.dispose();
});

test("a background press waits in the foreground queue, and neither it nor a dismissal is a background event", async () => {
  const fake = fakeNotifee();

  const client = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  const seen: string[] = [];

  await client.registerBackgroundHandler((event) => {
    seen.push(event.kind);
  });
  await fake.background({
    type: 1,
    detail: {
      notification: remote("remote", "one"),
      pressAction: { id: "default" },
    },
  });
  await fake.background({
    type: 0,
    detail: { notification: remote("other", "two") },
  });

  expect(seen).toEqual([]);
  expect(client.interactions.get()).toHaveLength(1);
  client.dispose();
});

test("a disposed runtime neither takes the background slot nor lets a retained handler act", async () => {
  const fake = fakeNotifee();

  const link = connect(
    notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
  );

  await link.connection.background?.();

  expect(fake.sdk.onBackgroundEvent).toHaveBeenCalledTimes(1);
  await fake.background({ type: 3, detail: { notification: remote("one") } });

  expect(link.background).toHaveLength(1);
  link.dispose();
  await fake.background({ type: 3, detail: { notification: remote("two") } });
  await link.connection.background?.();

  expect(link.background).toHaveLength(1);
  expect(fake.sdk.onBackgroundEvent).toHaveBeenCalledTimes(1);
});

test("registering after disposal fails without touching the background slot", async () => {
  const fake = fakeNotifee();

  const client = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  client.dispose();

  expect(await client.registerBackgroundHandler(() => undefined)).toMatchObject(
    {
      status: "failed",
      error: { code: "DISPOSED" },
    },
  );
  expect(fake.sdk.onBackgroundEvent).not.toHaveBeenCalled();
});

test("a failing sink is reported and the background task still settles", async () => {
  const fake = fakeNotifee();

  const link = connect(
    notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    {
      sink: {
        background: async () => {
          throw new Error("handler bug");
        },
      },
    },
  );

  await link.connection.background?.();
  await expect(
    fake.background({ type: 3, detail: { notification: remote("one") } }),
  ).resolves.toBeUndefined();

  expect(link.errors).toMatchObject([
    { code: "NATIVE_REJECTION", operation: "notifee.event" },
  ]);
  link.dispose();
});

const press = (id: string) => ({
  type: 1,
  detail: {
    notification: remote(id, id),
    pressAction: { id: "default" },
  },
});

const platforms: Array<"ios" | "android"> = ["ios", "android"];

test.each(platforms)(
  "%s: starting takes the background slot so a press taken while the app is not resumed is not lost",
  async (platform) => {
    const fake = fakeNotifee();

    const client = new Chime({
      adapter: notifee({
        sdk: fake.sdk,
        platform,
        android: { channel: messages },
      }),
      schema,
    });

    await client.start();

    expect(fake.sdk.onBackgroundEvent).toHaveBeenCalledTimes(1);

    await fake.background(press("one"));
    await fake.background({
      type: 2,
      detail: {
        notification: remote("two", "two"),
        pressAction: { id: "read" },
      },
    });

    expect(client.interactions.get()).toHaveLength(1);
    client.dispose();
  },
);

test("registering a background handler after starting reuses the slot and routes to the handler", async () => {
  const fake = fakeNotifee();

  const client = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  const seen: string[] = [];

  await client.start();
  await client.registerBackgroundHandler((event) => {
    seen.push(event.kind);
  });

  expect(fake.sdk.onBackgroundEvent).toHaveBeenCalledTimes(1);

  await fake.background({
    type: 2,
    detail: {
      notification: remote("two", "two"),
      pressAction: { id: "read" },
    },
  });

  expect(seen).toEqual(["action"]);
  client.dispose();
});

test("a retained background handler drops events once the runtime is disposed", async () => {
  const fake = fakeNotifee();

  const link = connect(
    notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
  );

  await fake.background(press("one"));

  expect(link.interactions).toHaveLength(1);
  link.dispose();
  await fake.background(press("two"));

  expect(link.interactions).toHaveLength(1);
});

test("a runtime disposed while it acquires never takes the background slot", async () => {
  const fake = fakeNotifee();

  const client = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema,
  });

  fake.sdk.onForegroundEvent.mockImplementationOnce(() => {
    client.dispose();

    return () => undefined;
  });

  expect(await client.start()).toMatchObject({ status: "failed" });
  expect(fake.sdk.onBackgroundEvent).not.toHaveBeenCalled();
});
