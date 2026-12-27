import { Chime } from "@priemskiyyy/chime";
import type { Notification } from "expo-notifications";
import { expo } from "src/expo";
import {
  fakeExpo,
  fakeExpoNotification,
  fakeExpoRemoteMessage,
} from "src/fakeExpo.fixture";
import { PRESENT, SUPPRESS } from "src/utils/constants/native";
import { expect, test } from "vitest";
import { z } from "zod";

const envelope = (data: string) =>
  JSON.stringify({ v: 1, type: "message", event: { id: data }, data });

type Trigger = NonNullable<Notification["request"]["trigger"]>;

const arrive = (data: Record<string, unknown>, trigger: Trigger | null) => {
  const base = fakeExpoNotification();

  return {
    ...base,
    request: {
      ...base.request,
      trigger,
      content: { ...base.request.content, data },
    },
  };
};

const start = async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: { message: z.string() },
    foreground: () => ({ action: "present" }),
  });

  const seen: string[] = [];

  client.events.on("received", ({ notification }) => {
    seen.push(notification.data);
  });
  client.events.on("unrecognized", ({ reason }) => {
    seen.push(reason);
  });

  await client.start();

  const deliver = (notification: Notification) => {
    fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](notification);
  };

  return { fake, client, seen, deliver };
};

test("an iOS push carries the envelope at the payload root when the SDK left content.data empty", async () => {
  const { client, seen, deliver } = await start();

  deliver(
    arrive(
      {},
      {
        type: "push",
        payload: { aps: { alert: "x" }, chime: envelope("root") },
      },
    ),
  );

  expect(seen).toEqual(["root"]);
  client.dispose();
});

test("an iOS push carries the envelope under a body object", async () => {
  const { client, seen, deliver } = await start();

  deliver(
    arrive(
      {},
      {
        type: "push",
        payload: { aps: {}, body: { chime: envelope("body") } },
      },
    ),
  );

  expect(seen).toEqual(["body"]);
  client.dispose();
});

test("the payload root wins over a body object", async () => {
  const { client, seen, deliver } = await start();

  deliver(
    arrive(
      {},
      {
        type: "push",
        payload: { chime: envelope("root"), body: { chime: envelope("body") } },
      },
    ),
  );

  expect(seen).toEqual(["root"]);
  client.dispose();
});

test("an Android push carries the envelope in the Firebase data map", async () => {
  const { client, seen, deliver } = await start();

  deliver(
    arrive(
      {},
      {
        type: "push",
        remoteMessage: fakeExpoRemoteMessage("m1", {
          chime: envelope("fcm"),
        }),
      },
    ),
  );

  expect(seen).toEqual(["fcm"]);
  client.dispose();
});

test("content.data wins over the trigger", async () => {
  const { client, seen, deliver } = await start();

  deliver(
    arrive(
      { chime: envelope("content") },
      {
        type: "push",
        payload: { chime: envelope("root") },
        remoteMessage: fakeExpoRemoteMessage("m1", { chime: envelope("fcm") }),
      },
    ),
  );

  expect(seen).toEqual(["content"]);
  client.dispose();
});

test("a value that is not a string is skipped for the next source", async () => {
  const { client, seen, deliver } = await start();

  deliver(
    arrive(
      { chime: { nested: true } },
      { type: "push", payload: { chime: envelope("root") } },
    ),
  );
  deliver(
    arrive(
      { chime: 1 },
      { type: "push", payload: { chime: ["x"], body: { chime: null } } },
    ),
  );
  deliver(arrive({}, { type: "push", payload: { body: "chime" } }));
  deliver(arrive({}, { type: "push", payload: { body: [envelope("body")] } }));

  expect(seen).toEqual([
    "root",
    "missing-envelope",
    "missing-envelope",
    "missing-envelope",
  ]);
  client.dispose();
});

test("a notification that was not a push ignores a payload on its trigger", async () => {
  const { client, seen, deliver } = await start();

  const local = { type: "unknown" } satisfies Trigger;
  const stray = { ...local, payload: { chime: envelope("stray") } };

  deliver(arrive({}, stray));
  deliver(arrive({}, null));

  expect(seen).toEqual(["missing-envelope", "missing-envelope"]);
  client.dispose();
});

test("the foreground handler answers a payload-only iOS push as a recognized one", async () => {
  const { fake, client } = await start();

  const handler = fake.sdk.setNotificationHandler.mock.calls[0]?.[0];

  expect(
    await handler?.handleNotification(
      arrive({}, { type: "push", payload: { chime: envelope("root") } }),
    ),
  ).toEqual(PRESENT);
  expect(
    await handler?.handleNotification(
      arrive({}, { type: "push", payload: { aps: {} } }),
    ),
  ).toEqual(SUPPRESS);
  client.dispose();
});
