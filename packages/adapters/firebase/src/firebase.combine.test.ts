import { expect, test } from "vitest";
import { z } from "zod";
import { Chime, combine, createNotificationAdapter } from "@priemskiyyy/chime";
import type { AdapterSink } from "@priemskiyyy/chime";

import { fakeFirebase } from "src/fakeFirebase.fixture";
import { firebase } from "src/firebase";

const ENVELOPE = '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}';

const presenter = () => {
  const sinks: AdapterSink[] = [];
  const displayed: string[] = [];

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "presenter",
      operations: ["display"],
      resources: [],
      actions: { foreground: true, background: false, text: false },
    },
    acquire: ({ sink }) => {
      sinks.push(sink);

      return {
        ports: {
          display: async ({ ref }) => {
            displayed.push(ref.id);

            return { status: "accepted", value: ref };
          },
        },
        ready: Promise.resolve(undefined),
      };
    },
  });

  return { adapter, sinks, displayed };
};

test("paired with a presenter, Firebase leaves presses to the presenter and still receives", async () => {
  const fixture = fakeFirebase();
  const { adapter, sinks } = presenter();

  fixture.sdk.getInitialNotification.mockResolvedValue({
    messageId: "initial",
    data: { chime: ENVELOPE },
  });

  const client = new Chime({
    adapter: combine({
      transport: firebase({ ...fixture, platform: "ios" }),
      presenter: adapter,
    }),
    schema: { message: z.string() },
  });

  const received: string[] = [];
  const pressed: string[] = [];

  client.events.on("received", (event) =>
    received.push(event.notification.data),
  );
  client.events.on("interaction", ({ interaction }) =>
    pressed.push(interaction.kind),
  );
  await client.start();
  await client.push.register();
  fixture.emit.open({ messageId: "opened", data: { chime: ENVELOPE } });

  expect(fixture.listeners()).toBe(3);
  expect(fixture.sdk.getInitialNotification).not.toHaveBeenCalled();
  expect(pressed).toEqual([]);
  expect(client.interactions.get()).toHaveLength(0);
  expect(client.push.get().endpoints[0]?.value).toBe("fcm-token");

  fixture.emit.message({ messageId: "live", data: { chime: ENVELOPE } });

  expect(received).toEqual(["hello"]);
  expect(sinks).toHaveLength(1);
  client.dispose();

  expect(fixture.listeners()).toBe(0);
});

test("paired with a presenter, a message the provider shows is never displayed a second time", async () => {
  const fixture = fakeFirebase();
  const { adapter, displayed } = presenter();

  const client = new Chime({
    adapter: combine({
      transport: firebase({ ...fixture, platform: "ios" }),
      presenter: adapter,
    }),
    schema: { message: z.string() },
    foreground: () => ({ action: "present" }),
  });

  const received: string[] = [];

  client.events.on("received", (event) =>
    received.push(event.notification.data),
  );
  await client.start();
  fixture.emit.message({
    messageId: "shown",
    data: { chime: ENVELOPE },
    notification: { title: "Hello", body: "World" },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(received).toEqual(["hello"]);
  expect(displayed).toEqual([]);
  client.dispose();
});

test("paired with a presenter, Firebase's background receipt reaches the one application handler", async () => {
  const fixture = fakeFirebase();
  const { adapter } = presenter();

  const client = new Chime({
    adapter: combine({
      transport: firebase({ ...fixture, platform: "android" }),
      presenter: adapter,
    }),
    schema: { message: z.string() },
  });

  const events: string[] = [];

  const registration = client.registerBackgroundHandler((event) => {
    events.push(event.kind);
  });

  const handler = fixture.sdk.setBackgroundMessageHandler.mock.calls[0]?.[1];

  expect(await registration).toEqual({ status: "registered" });
  await handler?.({ messageId: "bg", data: { chime: ENVELOPE } });

  expect(events).toEqual(["received"]);
  client.dispose();
});
