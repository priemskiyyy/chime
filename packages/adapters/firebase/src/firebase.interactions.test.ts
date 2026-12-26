import { expect, test } from "vitest";
import { z } from "zod";
import { Chime } from "@priemskiyyy/chime";

import { fakeFirebase } from "src/fakeFirebase.fixture";
import { firebase } from "src/firebase";

const ENVELOPE = '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}';

const create = (platform: "ios" | "android" = "ios") => {
  const fixture = fakeFirebase();

  const client = new Chime({
    adapter: firebase({ ...fixture, platform }),
    schema: { message: z.string() },
  });

  return { fixture, client };
};

test("initial and live opens correlate while data-only receipt keeps application ownership", async () => {
  const fixture = fakeFirebase();

  const message = {
    messageId: "initial",
    data: {
      chime: '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}',
    },
    notification: { title: "Hello", body: "World" },
  };

  fixture.sdk.getInitialNotification.mockResolvedValue(message);
  fixture.sdk.isDeviceRegisteredForRemoteMessages.mockReturnValue(true);

  const client = new Chime({
    adapter: firebase({ ...fixture, platform: "ios" }),
    schema: { message: z.string() },
  });

  const received: string[] = [];

  client.events.on("received", (event) =>
    received.push(event.notification.data),
  );
  await client.start();
  await client.push.register();
  await client.push.refresh();
  fixture.emit.open(message);
  fixture.emit.message({
    messageId: message.messageId,
    data: message.data,
  });

  expect(client.interactions.get()).toHaveLength(1);
  expect(received).toEqual(["hello"]);
  expect(fixture.sdk.registerDeviceForRemoteMessages).not.toHaveBeenCalled();
  client.dispose();
});

test("a press is a body press that keeps the message, and a notification-less message is received, not pressed", async () => {
  const { fixture, client } = create();
  const received: string[] = [];
  const pressed: Array<{ kind: string; native: object }> = [];

  const message = {
    messageId: "m2",
    data: { chime: ENVELOPE.replace("e1", "e2") },
    notification: { title: "Hello" },
  };

  client.events.on("received", (event) => received.push(event.origin));
  client.events.on("interaction", ({ interaction, native }) =>
    pressed.push({ kind: interaction.kind, native }),
  );
  await client.start();
  fixture.emit.message({ messageId: "m1", data: { chime: ENVELOPE } });
  fixture.emit.open(message);

  expect(received).toEqual(["remote"]);
  expect(pressed).toEqual([{ kind: "press", native: message }]);
  client.dispose();
});

test("an initial notification without a Chime envelope is unrecognized, not pressed", async () => {
  const { fixture, client } = create();
  const unrecognized: string[] = [];

  fixture.sdk.getInitialNotification.mockResolvedValue({
    messageId: "foreign",
    data: { other: "x" },
  });
  client.events.on("unrecognized", (event) => unrecognized.push(event.reason));
  await client.start();
  await Promise.resolve();
  await Promise.resolve();

  expect(unrecognized).toEqual(["missing-envelope"]);
  expect(client.interactions.get()).toHaveLength(0);
  client.dispose();
});
