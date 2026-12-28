import { Chime, notification } from "@priemskiyyy/chime";
import type { NotificationResponse } from "expo-notifications";
import { expo } from "src/expo";
import { fakeExpo, fakeExpoNotification, wait } from "src/fakeExpo.fixture";
import type { ExpoTaskManagerLike } from "src/types/ExpoTaskManagerLike";
import { PRESENT_ON_ANDROID } from "src/utils/constants/native";
import { expect, test, vi } from "vitest";
import { z } from "zod";

const ENVELOPE = '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}';

const schema = {
  message: notification({
    schema: z.string(),
    actions: {
      open: { title: "Open", execution: "foreground" },
      reply: {
        title: "Reply",
        execution: "background",
        input: z.string(),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};

const start = async (clock: () => number = () => 1000, present = false) => {
  const fake = fakeExpo();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
      background: { manager, task: { id: "notifications" } },
    }),
    schema,
    now: clock,
    ...(present ? { foreground: () => ({ action: "present" }) } : {}),
  });

  const seen: string[] = [];

  await client.start();
  await client.registerBackgroundHandler((event) => {
    seen.push(
      event.kind === "action"
        ? `action:${event.interaction.action}:${String(event.interaction.input)}`
        : event.kind,
    );
  });

  const live = (response: NotificationResponse) => {
    fake.sdk.addNotificationResponseReceivedListener.mock.calls[0]?.[0](
      response,
    );
  };

  const task = async (
    data: NotificationResponse | NotificationTaskData,
    messageId?: string,
  ) => {
    const payload = messageId === undefined ? data : { ...data, messageId };

    await manager.defineTask.mock.calls[0]?.[1]({
      data: payload,
      error: null,
      executionInfo: { eventId: "event", taskName: "notifications" },
    });
  };

  return { fake, client, seen, live, task };
};

type NotificationTaskData = {
  notification: null;
  data: { chime: string };
};

const tap = (action: string, userText?: string): NotificationResponse => ({
  notification: fakeExpoNotification(),
  actionIdentifier: action,
  ...(userText === undefined ? {} : { userText }),
});

test("one background action tap that reaches the listener and the task runs the handler once", async () => {
  const { client, seen, live, task } = await start();

  live(tap("reply", "later"));
  await task(tap("reply", "later"));
  await wait(5);

  expect(seen).toEqual(["action:reply:later"]);
  client.dispose();
});

test("the task arriving first does not run the handler again for the listener", async () => {
  const { client, seen, live, task } = await start();

  await task(tap("reply", "later"));
  live(tap("reply", "later"));
  await wait(5);

  expect(seen).toEqual(["action:reply:later"]);
  client.dispose();
});

test("one foreground action tap that reaches the listener and the task is queued once", async () => {
  const { client, live, task } = await start();

  live(tap("open"));
  await task(tap("open"));
  await wait(5);

  expect(client.interactions.get()).toHaveLength(1);
  client.dispose();
});

test("a different reply, another action and a tap after the window are separate taps", async () => {
  let now = 1000;
  const { client, seen, live, task } = await start(() => now);

  live(tap("reply", "one"));
  await task(tap("reply", "one"));
  live(tap("reply", "two"));
  await task(tap("reply", "two"));
  now = 1500;
  live(tap("open"));
  now = 4000;
  live(tap("reply", "one"));
  await task(tap("reply", "one"));
  await wait(5);

  expect(seen).toEqual([
    "action:reply:one",
    "action:reply:two",
    "action:reply:one",
  ]);
  expect(client.interactions.get()).toHaveLength(1);
  client.dispose();
});

test("two presses on the same notification are two presses", async () => {
  const { fake, client, live } = await start();

  const press = {
    notification: fakeExpoNotification(),
    actionIdentifier: fake.sdk.DEFAULT_ACTION_IDENTIFIER,
  };

  live(press);
  live(press);
  await wait(5);

  expect(client.interactions.get()).toHaveLength(2);
  client.dispose();
});

test("a foreground push the listener delivered is not delivered again by the task", async () => {
  const { fake, client, seen, task } = await start();
  const received: string[] = [];

  client.events.on("received", ({ execution }) => {
    received.push(execution.runtime);
  });
  fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
    fakeExpoNotification(),
  );
  await task({ notification: null, data: { chime: ENVELOPE } });

  expect(received).toEqual(["unknown"]);
  expect(seen).toEqual([]);
  client.dispose();
});

test("a push the foreground handler answered is not delivered again by the task", async () => {
  const { fake, client, seen, task } = await start();
  const received: string[] = [];

  client.events.on("received", ({ execution }) => {
    received.push(execution.runtime);
  });
  await fake.sdk.setNotificationHandler.mock.calls[0]?.[0]?.handleNotification(
    fakeExpoNotification(),
  );
  await task({ notification: null, data: { chime: ENVELOPE } });

  expect(received).toEqual(["unknown"]);
  expect(seen).toEqual([]);
  client.dispose();
});

test("a push no listener saw, or one with another envelope, still reaches the task", async () => {
  const { fake, client, seen, task } = await start();

  fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
    fakeExpoNotification(),
  );
  await task({
    notification: null,
    data: { chime: ENVELOPE.replace("hello", "other") },
  });

  expect(seen).toEqual(["received"]);
  client.dispose();
});

test("a push the task delivered before the listener is delivered once when both carry the FCM message id", async () => {
  const { fake, client, task } = await start();
  const received: string[] = [];

  client.events.on("received", ({ execution }) => {
    received.push(execution.runtime);
  });
  await task({ notification: null, data: { chime: ENVELOPE } }, "m1");
  fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
    fakeExpoNotification("m1", "m1"),
  );
  await fake.sdk.setNotificationHandler.mock.calls[0]?.[0]?.handleNotification(
    fakeExpoNotification("m1", "m1"),
  );

  expect(received).toEqual(["headless"]);
  client.dispose();
});

test("the shared FCM message id also drops a late task after the listener, beyond the repeat window", async () => {
  let now = 1000;
  const { fake, client, task } = await start(() => now);
  const received: string[] = [];

  client.events.on("received", ({ execution }) => {
    received.push(execution.runtime);
  });
  fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
    fakeExpoNotification("m1", "m1"),
  );
  now = 9000;
  await task({ notification: null, data: { chime: ENVELOPE } }, "m1");

  expect(received).toEqual(["unknown"]);
  client.dispose();
});

test("two messages with different ids and the same envelope are two pushes in either order", async () => {
  const { fake, client, task } = await start();
  const received: string[] = [];

  client.events.on("received", ({ execution }) => {
    received.push(execution.runtime);
  });
  await task({ notification: null, data: { chime: ENVELOPE } }, "m1");
  fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
    fakeExpoNotification("m2", "m2"),
  );

  expect(received).toEqual(["headless", "unknown"]);
  client.dispose();
});

test("without a message id a task that ran before the listener is not recognized as the same push", async () => {
  const { fake, client, task } = await start();
  const received: string[] = [];

  client.events.on("received", ({ execution }) => {
    received.push(execution.runtime);
  });
  await task({ notification: null, data: { chime: ENVELOPE } });
  fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0](
    fakeExpoNotification(),
  );

  expect(received).toEqual(["headless", "unknown"]);
  client.dispose();
});

test("the foreground policy still decides for a listener that follows its task", async () => {
  const { fake, client, task } = await start(() => 1000, true);

  await task({ notification: null, data: { chime: ENVELOPE } }, "m1");

  expect(
    await fake.sdk.setNotificationHandler.mock.calls[0]?.[0]?.handleNotification(
      fakeExpoNotification("m1", "m1"),
    ),
  ).toEqual(PRESENT_ON_ANDROID);
  client.dispose();
});
