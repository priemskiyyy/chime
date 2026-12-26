import { Chime, combine, notification } from "@priemskiyyy/chime";
import type { AdapterSink } from "@priemskiyyy/chime";
import { expect, test, vi } from "vitest";
import { z } from "zod";

import { fakeNotifee, wire } from "src/fakeNotifee.fixture";
import { fakeTransport } from "src/fakeTransport.fixture";
import { notifee } from "src/notifee";

const messages = { id: "messages", name: "Messages" };
const platforms: Array<"ios" | "android"> = ["ios", "android"];

const background = {
  message: notification({
    schema: z.string(),
    actions: { read: { title: "Read", execution: "background" } },
  }),
};

const reply = {
  message: notification({
    schema: z.string(),
    actions: {
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string(),
        text: { placeholder: "Message", submit: "Send" },
      },
    },
  }),
};

const twoActions = {
  message: notification({
    schema: z.string(),
    actions: {
      read: { title: "Read", execution: "background" },
      archive: { title: "Archive", execution: "background" },
    },
  }),
};

test("construction calls nothing on the SDK", () => {
  const fake = fakeNotifee();

  notifee({
    sdk: fake.sdk,
    platform: "android",
    android: { channel: messages },
  });

  for (const method of Object.values(fake.sdk)) {
    expect(method).not.toHaveBeenCalled();
  }

  expect(fake.listeners()).toBe(0);
});

test("starting on Android installs the default channel and no push registration", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema: background,
  });

  await chime.start();

  expect(fake.sdk.createChannel).toHaveBeenCalledWith({
    id: "messages",
    name: "Messages",
    importance: 3,
  });
  expect(fake.sdk.setNotificationCategories).not.toHaveBeenCalled();
  expect(chime.push.get().status).toBe("unsupported");
  chime.dispose();
});

test("Android display maps the channel, group, press action and background actions", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema: background,
  });

  await chime.start();

  const result = await chime.display({
    type: "message",
    id: "local",
    data: "hello",
    content: { title: "Hello" },
    android: { group: { id: "conversation" } },
  });

  expect(result.status).toBe("submitted");
  expect(fake.sdk.displayNotification.mock.calls[0]?.[0].android).toEqual({
    channelId: "messages",
    groupId: "conversation",
    pressAction: { id: "default", launchActivity: "default" },
    actions: [{ title: "Read", pressAction: { id: "read" } }],
  });
  chime.dispose();
});

test("a notification carries its minted ID and the wire envelope for the event handlers", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    namespace: "app",
    schema: background,
  });

  await chime.start();
  await chime.display({
    type: "message",
    id: "one",
    data: "hello",
    content: { title: "Hello", body: "World", subtitle: "Now" },
  });

  const displayed = fake.sdk.displayNotification.mock.calls[0]?.[0];

  expect(displayed).toMatchObject({
    id: 'chime:1:["app","notifee","one"]',
    title: "Hello",
    body: "World",
    subtitle: "Now",
  });
  expect(JSON.parse(String(displayed?.data?.chime))).toMatchObject({
    type: "message",
    data: "hello",
  });
  chime.dispose();
});

test("Android installs every declared action, in declaration order", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema: twoActions,
  });

  await chime.start();
  await chime.display({
    type: "message",
    id: "one",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(
    fake.sdk.displayNotification.mock.calls[0]?.[0].android?.actions,
  ).toEqual([
    { title: "Read", pressAction: { id: "read" } },
    { title: "Archive", pressAction: { id: "archive" } },
  ]);
  chime.dispose();
});

test("Android reply input carries a placeholder and no submit label, which Notifee does not have", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema: reply,
  });

  await chime.start();
  await chime.display({
    type: "message",
    id: "one",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(
    fake.sdk.displayNotification.mock.calls[0]?.[0].android?.actions,
  ).toEqual([
    {
      title: "Reply",
      pressAction: { id: "reply", launchActivity: "default" },
      input: { placeholder: "Message" },
    },
  ]);
  chime.dispose();
});

test("a request channel replaces the default one", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema: background,
  });

  await chime.start();
  await chime.display({
    type: "message",
    id: "one",
    data: "hello",
    content: { title: "Hello" },
    android: { channel: { id: "alerts" } },
  });
  await chime.display({
    type: "message",
    id: "two",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(
    fake.sdk.displayNotification.mock.calls.map(
      ([displayed]) => displayed.android?.channelId,
    ),
  ).toEqual(["alerts", "messages"]);
  expect(fake.sdk.createChannel).toHaveBeenCalledTimes(1);
  chime.dispose();
});

test("iOS registers the declared categories and maps category, thread and text input", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: reply,
  });

  await chime.start();

  expect(
    fake.sdk.setNotificationCategories.mock.calls[0]?.[0][0],
  ).toMatchObject({
    id: "default.message",
    actions: [
      {
        id: "reply",
        title: "Reply",
        foreground: true,
        input: { placeholderText: "Message", buttonText: "Send" },
      },
    ],
  });
  expect(fake.sdk.createChannel).not.toHaveBeenCalled();
  expect(
    (
      await chime.display({
        type: "message",
        id: "one",
        data: "hello",
        content: { title: "Hello" },
        ios: { thread: { id: "conversation" } },
      })
    ).status,
  ).toBe("submitted");
  expect(fake.sdk.displayNotification.mock.calls[0]?.[0].ios).toEqual({
    categoryId: "default.message",
    threadId: "conversation",
  });
  chime.dispose();
});

test("iOS background actions leave the app closed", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: twoActions,
  });

  await chime.start();

  expect(
    fake.sdk.setNotificationCategories.mock.calls[0]?.[0][0]?.actions,
  ).toEqual([
    { id: "read", title: "Read", foreground: false },
    { id: "archive", title: "Archive", foreground: false },
  ]);
  chime.dispose();
});

test("iOS attaches the category of its namespace and type to every notification with actions, and none to a type without", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    namespace: "app",
    schema: { ...twoActions, note: z.string() },
  });

  await chime.start();

  expect(
    fake.sdk.setNotificationCategories.mock.calls[0]?.[0].map(
      (category) => category.id,
    ),
  ).toEqual(["app.message"]);

  expect(
    (
      await chime.display({
        type: "message",
        id: "one",
        data: "hello",
        content: { title: "Hello" },
      })
    ).status,
  ).toBe("submitted");
  expect(
    (
      await chime.display({
        type: "note",
        id: "two",
        data: "hello",
        content: { title: "Hello" },
      })
    ).status,
  ).toBe("submitted");

  expect(fake.sdk.displayNotification.mock.calls[0]?.[0].ios).toEqual({
    categoryId: "app.message",
  });
  expect(fake.sdk.displayNotification.mock.calls[1]?.[0].ios).toEqual({});
  chime.dispose();
});

test("iOS installs every declared action under the derived category, and a display carries that category whole", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    namespace: "app",
    schema: { message: twoActions.message },
  });

  await chime.start();
  await chime.display({
    type: "message",
    id: "one",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(fake.sdk.setNotificationCategories).toHaveBeenCalledTimes(1);
  expect(fake.sdk.setNotificationCategories).toHaveBeenCalledWith([
    {
      id: "app.message",
      actions: [
        { id: "read", title: "Read", foreground: false },
        { id: "archive", title: "Archive", foreground: false },
      ],
    },
  ]);
  expect(fake.sdk.displayNotification.mock.calls[0]?.[0].ios).toEqual({
    categoryId: "app.message",
  });
  chime.dispose();
});

test("iOS without declared categories leaves the application's own categories alone", async () => {
  const fake = fakeNotifee();

  const chime = new Chime({
    adapter: notifee({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
  });

  await chime.start();

  expect(fake.sdk.setNotificationCategories).not.toHaveBeenCalled();
  chime.dispose();
});

test("an action named like Notifee's body press is refused when the runtime starts", async () => {
  for (const platform of platforms) {
    const fake = fakeNotifee();

    const chime = new Chime({
      adapter: notifee({
        sdk: fake.sdk,
        platform,
        android: { channel: messages },
      }),
      schema: {
        message: notification({
          schema: z.string(),
          actions: { default: { title: "Open", execution: "foreground" } },
        }),
      },
    });

    expect(await chime.start()).toMatchObject({
      status: "failed",
      error: { code: "INVALID_CONFIGURATION" },
    });
    expect(fake.listeners()).toBe(0);
    chime.dispose();
  }
});

test("a native display rejection fails the call without leaking the provider message", async () => {
  const fake = fakeNotifee();

  fake.sdk.displayNotification.mockRejectedValue(new Error("channel missing"));

  const chime = new Chime({
    adapter: notifee({
      sdk: fake.sdk,
      platform: "android",
      android: { channel: messages },
    }),
    schema: background,
  });

  await chime.start();

  const result = await chime.display({
    type: "message",
    id: "one",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(result.status).not.toBe("submitted");
  expect(JSON.stringify(result)).not.toContain("channel missing");
  chime.dispose();
});

test("a data-only push the core presents through the pair carries every action its type declares", async () => {
  const fake = fakeNotifee();
  const sinks: AdapterSink[] = [];

  const chime = new Chime({
    adapter: combine({
      transport: fakeTransport((sink) => sinks.push(sink)),
      presenter: notifee({
        sdk: fake.sdk,
        platform: "android",
        android: { channel: messages },
      }),
    }),
    schema: twoActions,
    foreground: () => ({ action: "present", content: { title: "Hello" } }),
  });

  await chime.start();
  sinks[0]?.foreground({
    payload: wire("e1"),
    content: {},
    native: {},
    ref: null,
    origin: "remote",
    occurrence: null,
    provenance: "live",
    presentation: "application-controlled",
    expires: null,
  });
  await vi.waitFor(() =>
    expect(fake.sdk.displayNotification).toHaveBeenCalledTimes(1),
  );

  expect(
    fake.sdk.displayNotification.mock.calls[0]?.[0].android?.actions?.map(
      (action) => action.pressAction.id,
    ),
  ).toEqual(["read", "archive"]);
  chime.dispose();
});
