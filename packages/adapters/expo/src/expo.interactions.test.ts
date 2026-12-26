import { expect, test } from "vitest";
import { z } from "zod";
import type { NotificationResponse } from "expo-notifications";
import { Chime, notification } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import { fakeExpo, fakeExpoNotification } from "src/fakeExpo.fixture";

test("initial responses and live actions retain their identity and callback provenance", async () => {
  const fake = fakeExpo();

  const response = {
    notification: fakeExpoNotification(),
    actionIdentifier: fake.sdk.DEFAULT_ACTION_IDENTIFIER,
  };

  fake.sdk.getLastNotificationResponseAsync.mockResolvedValue(response);

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: {
      message: notification({
        schema: z.string(),
        actions: { open: { title: "Open", execution: "foreground" } },
      }),
    },
  });

  const actions: Array<string | null> = [];

  client.events.on("interaction", ({ interaction }) =>
    actions.push(interaction.action),
  );
  await client.start();
  fake.sdk.addNotificationResponseReceivedListener.mock.calls[0]?.[0](response);
  fake.sdk.addNotificationResponseReceivedListener.mock.calls[0]?.[0]({
    ...response,
    actionIdentifier: "open",
  });

  expect(actions).toEqual([null, "open"]);
  client.dispose();
});

const reply = notification({
  schema: z.string(),
  actions: {
    open: { title: "Open", execution: "foreground" },
    reply: {
      title: "Reply",
      execution: "foreground",
      input: z.string(),
      text: { placeholder: "Reply", submit: "Send" },
    },
  },
});

const press = (fake: ReturnType<typeof fakeExpo>): NotificationResponse => ({
  notification: fakeExpoNotification(),
  actionIdentifier: fake.sdk.DEFAULT_ACTION_IDENTIFIER,
});

test("a press delivered live before the launch read resolves is delivered once", async () => {
  const fake = fakeExpo();
  const response = press(fake);

  let release: (value: NotificationResponse | null) => undefined = () =>
    undefined;

  fake.sdk.getLastNotificationResponseAsync.mockReturnValue(
    new Promise((resolve) => {
      release = (value) => {
        resolve(value);
      };
    }),
  );

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: { message: reply },
  });

  const kinds: string[] = [];

  client.events.on("interaction", ({ interaction }) =>
    kinds.push(interaction.kind),
  );
  await client.start();
  fake.sdk.addNotificationResponseReceivedListener.mock.calls[0]?.[0](response);
  release(response);
  await new Promise((resolve) => setTimeout(resolve, 10));

  expect(kinds).toEqual(["press"]);
  client.dispose();
});

test("an empty launch read delivers nothing and a failed one is reported, not thrown", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: { message: reply },
    diagnostics: { history: 10 },
  });

  const kinds: string[] = [];

  client.events.on("interaction", ({ interaction }) =>
    kinds.push(interaction.kind),
  );
  await client.start();

  expect(kinds).toEqual([]);
  client.dispose();

  fake.sdk.getLastNotificationResponseAsync.mockRejectedValueOnce(
    new Error("unavailable on web"),
  );

  const failing = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: { message: reply },
  });

  expect((await failing.start()).status).toBe("active");
  failing.dispose();
});

test("typed text replies keep the user's text and unknown actions are invalid", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: { message: reply },
  });

  const inputs: Array<string | undefined> = [];
  const invalid: string[] = [];

  client.events.on("interaction", ({ interaction }) =>
    inputs.push(interaction.input),
  );
  client.events.on("invalid", ({ error }) => invalid.push(error.code));
  await client.start();

  const listener =
    fake.sdk.addNotificationResponseReceivedListener.mock.calls[0]?.[0];

  listener?.({
    ...press(fake),
    actionIdentifier: "reply",
    userText: "on my way",
  });
  listener?.({ ...press(fake), actionIdentifier: "unknown" });

  expect(inputs).toEqual(["on my way"]);
  expect(invalid).toEqual(["INVALID_ACTION"]);
  client.dispose();
});

test("received notifications keep their text and distinguish owned from remote ones", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: { message: z.string() },
  });

  const origins: string[] = [];
  const titles: Array<string | undefined> = [];

  client.events.on("received", ({ origin, notification }) => {
    origins.push(origin);
    titles.push(notification.content.title);
  });
  await client.start();

  const received = fake.sdk.addNotificationReceivedListener.mock.calls[0]?.[0];

  received?.(fakeExpoNotification());

  const bare = fakeExpoNotification('chime:1:["default","expo","bare"]');

  received?.({
    ...bare,
    request: {
      ...bare.request,
      content: { ...bare.request.content, title: null, body: null },
    },
  });

  expect(origins).toEqual(["remote", "local"]);
  expect(titles).toEqual(["Hello", undefined]);
  client.dispose();
});
