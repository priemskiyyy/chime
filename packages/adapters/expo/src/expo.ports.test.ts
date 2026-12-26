import { expect, test } from "vitest";
import type { NativeAction } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import {
  fakeExpo,
  fakeExpoContext,
  fakeExpoRequest,
} from "src/fakeExpo.fixture";

const REF = 'chime:1:["app","expo","reminder"]';

const android = (fake: ReturnType<typeof fakeExpo>, channel = true) =>
  expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    ...(channel
      ? { android: { channel: { id: "messages", name: "Messages" } } }
      : {}),
  });

const ios = (fake: ReturnType<typeof fakeExpo>) =>
  expo({ sdk: fake.sdk, platform: "ios", push: { service: "native" } });

test("display submits the owned identifier, text and envelope, with the channel on Android only", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();
  const { ports } = android(fake).acquire(subject.context);

  expect(await ports.display?.(fakeExpoRequest())).toMatchObject({
    status: "accepted",
    value: { id: "reminder", native: { id: REF } },
  });
  expect(fake.sdk.scheduleNotificationAsync).toHaveBeenLastCalledWith({
    identifier: REF,
    content: {
      title: "Hello",
      data: { chime: '{"v":1,"type":"message"}' },
    },
    trigger: { channelId: "messages" },
  });

  await ports.display?.(
    fakeExpoRequest({
      content: { title: "Hello", body: "World", subtitle: "Again" },
      android: { channel: { id: "alerts" } },
    }),
  );

  expect(fake.sdk.scheduleNotificationAsync.mock.lastCall?.[0]).toMatchObject({
    content: { title: "Hello", body: "World", subtitle: "Again" },
    trigger: { channelId: "alerts" },
  });
  subject.dispose();
});

test("display without any channel is immediate and leaves the channel to Expo", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();

  await android(fake, false)
    .acquire(subject.context)
    .ports.display?.(fakeExpoRequest());

  expect(fake.sdk.scheduleNotificationAsync.mock.lastCall?.[0].trigger).toBe(
    null,
  );
  expect(fake.sdk.setNotificationChannelAsync).not.toHaveBeenCalled();
  subject.dispose();
});

test("an Android channel is never sent to iOS", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();
  const { ports } = ios(fake).acquire(subject.context);

  await ports.display?.(
    fakeExpoRequest({ android: { channel: { id: "alerts" } } }),
  );

  expect(fake.sdk.scheduleNotificationAsync.mock.lastCall?.[0].trigger).toBe(
    null,
  );

  await ports.schedule?.(
    fakeExpoRequest({ android: { channel: { id: "alerts" } } }),
    { at: 5000 },
  );

  expect(fake.sdk.scheduleNotificationAsync.mock.lastCall?.[0].trigger).toEqual(
    { type: "date", date: 5000 },
  );
  subject.dispose();
});

test("schedule passes an absolute millisecond timestamp", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();
  const { ports } = android(fake).acquire(subject.context);

  await ports.schedule?.(fakeExpoRequest(), { at: 1_800_000_000_000 });

  expect(fake.sdk.scheduleNotificationAsync.mock.lastCall?.[0].trigger).toEqual(
    { type: "date", date: 1_800_000_000_000, channelId: "messages" },
  );
  subject.dispose();
});

test("thread and group options are refused instead of dropped", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();
  const { ports } = android(fake).acquire(subject.context);

  for (const request of [
    fakeExpoRequest({ ios: { thread: { id: "thread" } } }),
    fakeExpoRequest({ android: { group: { id: "group" } } }),
  ]) {
    expect(await ports.display?.(request)).toMatchObject({
      status: "rejected",
      error: { code: "UNSUPPORTED_OPERATION", operation: "expo.grouping" },
    });
  }

  expect(fake.sdk.scheduleNotificationAsync).not.toHaveBeenCalled();
  subject.dispose();
});

test("a type that declares actions is displayed under its derived category, and a plain type is not", async () => {
  const fake = fakeExpo();

  const reply: NativeAction = {
    id: "reply",
    title: "Reply",
    execution: "foreground",
  };

  const archive: NativeAction = {
    id: "archive",
    title: "Archive",
    execution: "background",
  };

  const subject = fakeExpoContext({
    definitions: new Map([
      [
        "message",
        {
          type: "message",
          actions: [reply, archive],
          ios: { category: { id: "app.message" } },
        },
      ],
      ["plain", { type: "plain", actions: [], ios: {} }],
    ]),
  });

  const { ports } = android(fake).acquire(subject.context);

  expect(
    await ports.display?.(fakeExpoRequest({ actions: [reply, archive] })),
  ).toMatchObject({ status: "accepted" });
  expect(
    fake.sdk.scheduleNotificationAsync.mock.lastCall?.[0].content
      .categoryIdentifier,
  ).toBe("app.message");
  expect(
    await ports.display?.(fakeExpoRequest({ type: "plain" })),
  ).toMatchObject({ status: "accepted" });
  expect(
    fake.sdk.scheduleNotificationAsync.mock.lastCall?.[0].content,
  ).not.toHaveProperty("categoryIdentifier");
  subject.dispose();
});
