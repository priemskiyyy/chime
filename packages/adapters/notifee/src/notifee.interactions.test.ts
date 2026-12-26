import type { Event, InitialNotification } from "@notifee/react-native";
import { Chime, notification } from "@priemskiyyy/chime";
import { expect, test } from "vitest";
import { z } from "zod";

import { connect } from "src/connect.fixture";
import { fakeNotifee, messages, remote, wire } from "src/fakeNotifee.fixture";
import { notifee } from "src/notifee";

const flush = async () => {
  for (let index = 0; index < 20; index += 1) {
    await Promise.resolve();
  }
};

const replying = {
  message: notification({
    schema: z.string(),
    actions: {
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string().trim(),
        text: { placeholder: "Message", submit: "Send" },
      },
    },
  }),
};

test("native events distinguish initial opens, dismissals, delivery and absent notification bodies", async () => {
  const fake = fakeNotifee();

  const notification = {
    id: "remote",
    data: {
      chime: '{"v":1,"type":"message","event":{"id":"one"},"data":"hello"}',
    },
  };

  fake.sdk.getInitialNotification.mockResolvedValue({
    notification,
    pressAction: { id: "default" },
  });

  const client = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
  });

  const observed: string[] = [];
  const background: string[] = [];

  client.events.on("interaction", ({ interaction }) =>
    observed.push(interaction.kind),
  );
  await client.start();
  await client.registerBackgroundHandler((event) => {
    background.push(event.kind);
  });

  const foreground = fake.sdk.onForegroundEvent.mock.calls[0]?.[0];
  const task = fake.sdk.onBackgroundEvent.mock.calls[0]?.[0];

  foreground?.({ type: 0, detail: { notification } });
  foreground?.({ type: 3, detail: { notification } });
  foreground?.({ type: 1, detail: {} });
  foreground?.({ type: 7, detail: { notification } });
  await task?.({ type: 3, detail: { notification } });
  await task?.({ type: 7, detail: { notification } });

  expect(observed).toEqual(["press", "dismiss"]);
  expect(background).toEqual(["received"]);
  expect(client.interactions.get()).toHaveLength(1);
  client.dispose();
});

test("a live reply carries its text and its action, and a press carries neither", () => {
  const fake = fakeNotifee();

  const link = connect(
    notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
  );

  fake.foreground({
    type: 2,
    detail: {
      notification: remote("remote"),
      pressAction: { id: "reply" },
      input: "On my way",
    },
  });
  fake.foreground({
    type: 1,
    detail: { notification: remote("remote"), pressAction: { id: "default" } },
  });
  fake.foreground({ type: 0, detail: { notification: remote("remote") } });

  expect(link.interactions).toMatchObject([
    { kind: "action", action: "reply", input: "On my way" },
    { kind: "press", action: null, input: undefined },
    { kind: "dismiss", action: null, input: undefined },
  ]);
  expect(link.interactions[0]).toMatchObject({
    provenance: "live",
    presentation: "provider-managed-uncontrolled",
    origin: "unknown",
    ref: null,
    payload: wire("remote"),
    occurrence: { id: "remote", confidence: "heuristic" },
  });
  link.dispose();
});

test("a delivered notification reports the text it has and nothing it lacks", () => {
  const fake = fakeNotifee();
  const link = connect(notifee({ sdk: fake.sdk, platform: "ios" }));

  fake.foreground({
    type: 3,
    detail: {
      notification: { id: "full", title: "Hi", body: "There", subtitle: "Now" },
    },
  });
  fake.foreground({ type: 3, detail: { notification: { id: "bare" } } });

  expect(link.received.map((event) => event.content)).toEqual([
    { title: "Hi", body: "There", subtitle: "Now" },
    {},
  ]);
  expect(link.received.map((event) => event.payload)).toEqual([
    undefined,
    undefined,
  ]);
  link.dispose();
});

test("an action press without its press action is not an interaction", () => {
  const fake = fakeNotifee();

  const link = connect(
    notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
  );

  fake.foreground({ type: 2, detail: { notification: remote("remote") } });
  fake.foreground({ type: 4, detail: { blocked: true } });

  expect(link.interactions).toEqual([]);
  expect(link.received).toEqual([]);
  link.dispose();
});

test("the initial notification keeps its action, its reply and its initial provenance", async () => {
  const fake = fakeNotifee();

  const link = connect(
    notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
  );

  expect(await link.connection.ports.initial?.()).toBeNull();

  fake.sdk.getInitialNotification.mockResolvedValueOnce({
    notification: remote("remote"),
    pressAction: { id: "reply" },
    input: "On my way",
  });
  fake.sdk.getInitialNotification.mockResolvedValueOnce({
    notification: remote("remote"),
    pressAction: { id: "default" },
  });

  expect(await link.connection.ports.initial?.()).toMatchObject({
    kind: "action",
    action: "reply",
    input: "On my way",
    provenance: "initial",
    occurrence: { id: "remote", confidence: "heuristic" },
  });
  expect(await link.connection.ports.initial?.()).toMatchObject({
    kind: "press",
    action: null,
    provenance: "initial",
  });
  link.dispose();
});

test("references decode under the owner the runtime was acquired with", () => {
  const fake = fakeNotifee();

  const standalone = connect(notifee({ sdk: fake.sdk, platform: "ios" }), {
    namespace: "app",
  });

  const paired = connect(notifee({ sdk: fake.sdk, platform: "ios" }), {
    namespace: "app",
    owner: "fcm+notifee",
  });

  const press = (id: string): Event => ({
    type: 1,
    detail: {
      notification: { id, data: { chime: wire("one") } },
      pressAction: { id: "default" },
    },
  });

  fake.sdk.onForegroundEvent.mock.calls[0]?.[0](
    press('chime:1:["app","notifee","one"]'),
  );
  fake.sdk.onForegroundEvent.mock.calls[1]?.[0](
    press('chime:1:["app","notifee","one"]'),
  );
  fake.sdk.onForegroundEvent.mock.calls[1]?.[0](
    press('chime:1:["app","fcm+notifee","one"]'),
  );

  expect(standalone.interactions).toMatchObject([
    { origin: "local", ref: { id: "one", owner: "notifee" } },
  ]);
  expect(paired.interactions).toMatchObject([
    { origin: "unknown", ref: null },
    { origin: "local", ref: { id: "one", owner: "fcm+notifee" } },
  ]);
  standalone.dispose();
  paired.dispose();
});

test("a sink that throws is reported and never escapes into the native listener", async () => {
  const fake = fakeNotifee();

  const link = connect(
    notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    {
      sink: {
        interaction: () => {
          throw new Error("consumer bug");
        },
        foreground: () => {
          throw new Error("consumer bug");
        },
      },
    },
  );

  expect(() => {
    fake.foreground({
      type: 1,
      detail: {
        notification: remote("remote"),
        pressAction: { id: "default" },
      },
    });
    fake.foreground({ type: 3, detail: { notification: remote("remote") } });
  }).not.toThrow();
  await flush();

  expect(link.errors).toMatchObject([
    { code: "NATIVE_REJECTION", operation: "notifee.event" },
    { code: "NATIVE_REJECTION", operation: "notifee.event" },
  ]);
  link.dispose();
});

test("a reply reaches the single consumer with its validated text", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: replying,
    execution: {
      get: () => ({ runtime: "application", visibility: "active" }),
      subscribe: () => () => undefined,
    },
  });

  const replies: Array<string | undefined> = [];

  chime.interactions.consume(
    (interaction) => {
      replies.push(interaction.input);

      return undefined;
    },
    { ready: true },
  );
  await chime.start();
  fake.foreground({
    type: 2,
    detail: {
      notification: remote("remote"),
      pressAction: { id: "reply" },
      input: "  On my way  ",
    },
  });
  await flush();

  expect(replies).toEqual(["On my way"]);
  chime.dispose();
});

test("an initial open and the same press delivered live become one interaction in either order", async () => {
  const initial: InitialNotification = {
    notification: remote("remote"),
    pressAction: { id: "default" },
  };

  for (const liveFirst of [false, true]) {
    const fake = fakeNotifee();
    let release: (value: InitialNotification | null) => void = () => undefined;

    fake.sdk.getInitialNotification.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );

    const chime = new Chime({
      adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
      schema: { message: z.string() },
    });

    await chime.start();

    if (liveFirst) {
      fake.foreground({ type: 1, detail: initial });
      await flush();
      release(initial);
    } else {
      release(initial);
      await flush();
      fake.foreground({ type: 1, detail: initial });
    }

    await flush();

    expect(chime.interactions.get()).toHaveLength(1);
    chime.dispose();
  }
});
