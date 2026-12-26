import { expect, test } from "vitest";
import { z } from "zod";
import type { NotificationClickResult } from "react-native-onesignal";
import { Chime, notification } from "@priemskiyyy/chime";
import { fakeOneSignal } from "src/fakeOneSignal.fixture";
import { oneSignal } from "src/oneSignal";

const create = () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: {
      message: notification({
        schema: z.string(),
        actions: { open: { title: "Open", execution: "foreground" } },
      }),
    },
  });

  const actions: Array<string | null> = [];
  const invalid: string[] = [];
  const unrecognized: string[] = [];

  client.events.on("interaction", ({ interaction }) =>
    actions.push(interaction.action),
  );
  client.events.on("invalid", ({ error }) => invalid.push(error.code));
  client.events.on("unrecognized", ({ reason }) => unrecognized.push(reason));

  return { fake, client, actions, invalid, unrecognized };
};

test("click callbacks retain declared action identity", async () => {
  const { fake, client, actions } = create();

  await client.start();
  fake.click({});
  fake.click({ actionId: "open" });

  expect(actions).toEqual([null, "open"]);
  client.dispose();
});

test("a tap on the body is a press whether OneSignal reports no action id, an empty one or a native null", async () => {
  const { fake, client, actions } = create();
  const native: NotificationClickResult = {};

  await client.start();
  fake.nullify(native, "actionId");
  fake.click(native);
  fake.click({ actionId: "" });
  fake.click({});

  expect(actions).toEqual([null, null, null]);
  expect(client.interactions.get()).toHaveLength(3);
  client.dispose();
});

test("an action id the schema does not declare is reported invalid and never consumed", async () => {
  const { fake, client, actions, invalid } = create();

  await client.start();
  fake.click({ actionId: "archive" });

  expect(actions).toEqual([]);
  expect(invalid).toEqual(["INVALID_ACTION"]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("a notification that is not Chime's is reported unrecognized, not pressed", async () => {
  const { fake, client, actions, unrecognized } = create();

  fake.notification.additionalData = {};
  await client.start();
  fake.click({ actionId: "open" });

  expect(actions).toEqual([]);
  expect(unrecognized).toEqual(["missing-envelope"]);
  client.dispose();
});

test("the click event carries OneSignal's notification as its native object", async () => {
  const { fake, client } = create();

  const natives: Array<typeof fake.notification> = [];

  client.events.on("interaction", ({ native }) => natives.push(native));
  await client.start();
  fake.click({ actionId: "open" });

  expect(natives).toEqual([fake.notification]);
  client.dispose();
});
