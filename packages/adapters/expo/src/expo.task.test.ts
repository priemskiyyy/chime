import type { NotificationTaskPayload } from "expo-notifications";
import { expo } from "src/expo";
import {
  fakeExpo,
  fakeExpoContext,
  fakeExpoNotification,
} from "src/fakeExpo.fixture";
import type { ExpoTaskManagerLike } from "src/types/ExpoTaskManagerLike";
import { expect, test, vi } from "vitest";

const ENVELOPE = '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}';

const parsePayload: (input: string) => NotificationTaskPayload = JSON.parse;

const start = async (platform: "ios" | "android" = "android") => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  const connection = expo({
    sdk: fake.sdk,
    platform,
    push: { service: "native" },
    background: { manager, task: { id: `task-${Math.random()}` } },
  }).acquire(subject.context);

  await connection.background?.();

  const execute = async (
    data: NotificationTaskPayload,
    eventId = "event-1",
  ) => {
    await manager.defineTask.mock.calls[0]?.[1]({
      data,
      error: null,
      executionInfo: { eventId, taskName: "task" },
    });
  };

  return { fake, subject, execute };
};

test("a headless iOS payload carries the envelope in data and was already shown by the system", async () => {
  const { subject, execute } = await start("ios");

  await execute(
    { notification: { aps: {} }, data: { chime: ENVELOPE }, aps: {} },
    "ios-1",
  );

  expect(subject.sink.background).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: ENVELOPE,
      origin: "remote",
      ref: null,
      provenance: "live",
      presentation: "provider-managed-uncontrolled",
      occurrence: { id: "ios-1", confidence: "native" },
    }),
  );
  subject.dispose();
});

test("a data-only payload is application controlled", async () => {
  const { subject, execute } = await start();

  await execute({ notification: null, data: { chime: ENVELOPE } });

  expect(subject.sink.background).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: ENVELOPE,
      presentation: "application-controlled",
    }),
  );
  subject.dispose();
});

test("Android dataString is parsed once, bounded, and only an object with a string envelope counts", async () => {
  const { subject, execute } = await start();

  const payloads = async (dataString: string) => {
    subject.sink.background.mockClear();
    await execute({ notification: null, data: { dataString } });

    return subject.sink.background.mock.calls.flatMap(([event]) => {
      if ("payload" in event) {
        return [event.payload];
      }

      return [];
    });
  };

  expect(await payloads(JSON.stringify({ chime: ENVELOPE }))).toEqual([
    ENVELOPE,
  ]);
  expect(await payloads(JSON.stringify([ENVELOPE]))).toEqual([undefined]);
  expect(await payloads(JSON.stringify(null))).toEqual([undefined]);
  expect(await payloads(JSON.stringify({ chime: { nested: true } }))).toEqual([
    undefined,
  ]);
  expect(await payloads("not json")).toEqual([undefined]);
  expect(
    await payloads(
      JSON.stringify({ chime: ENVELOPE, pad: "x".repeat(70_000) }),
    ),
  ).toEqual([undefined]);
  subject.dispose();
});

test("an Android data message of somebody else, where Expo leaves dataString null, is received without a payload", async () => {
  const { subject, execute } = await start();

  // Expo's native module writes null when the message has no `body`, whatever its type says.
  await execute(
    parsePayload(
      '{ "notification": null, "data": { "dataString": null, "from": "another service" } }',
    ),
  );

  expect(subject.sink.background).toHaveBeenCalledWith(
    expect.objectContaining({ payload: undefined }),
  );
  subject.dispose();
});

test("a background action carries its text", async () => {
  const { subject, execute } = await start();

  await execute({
    notification: fakeExpoNotification(),
    actionIdentifier: "reply",
    userText: "later",
  });

  expect(subject.sink.background).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: "action",
      action: "reply",
      input: "later",
      provenance: "live",
    }),
  );
  subject.dispose();
});

test("a task reporting an error becomes a native rejection and delivers nothing", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  await expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    background: { manager, task: { id: "failing" } },
  })
    .acquire(subject.context)
    .background?.();

  await manager.defineTask.mock.calls[0]?.[1]({
    data: { notification: null, data: {} },
    error: { code: 1, message: "failed" },
    executionInfo: { eventId: "error", taskName: "failing" },
  });

  expect(subject.sink.background).not.toHaveBeenCalled();
  expect(subject.sink.error).toHaveBeenCalledWith(
    expect.objectContaining({ code: "NATIVE_REJECTION" }),
  );
  subject.dispose();
});

test("an adapter module evaluated again over the same task manager keeps the task it already owns", async () => {
  const fake = fakeExpo();
  const defined = new Set<string>();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>((name) => {
      defined.add(name);
    }),
    isTaskDefined: (name: string) => defined.has(name),
  };

  const options = {
    sdk: fake.sdk,
    push: { service: "native" },
    background: { manager, task: { id: "reloaded" } },
  } satisfies Omit<Parameters<typeof expo>[0], "platform">;

  const first = fakeExpoContext();

  await expo({ ...options, platform: "android" })
    .acquire(first.context)
    .background?.();
  first.dispose();
  vi.resetModules();

  const reloaded = await import("src/expo");
  const second = fakeExpoContext();

  await reloaded
    .expo({ ...options, platform: "android" })
    .acquire(second.context)
    .background?.();

  expect(manager.defineTask).toHaveBeenCalledTimes(1);
  expect(fake.sdk.registerTaskAsync).toHaveBeenCalledTimes(2);

  await manager.defineTask.mock.calls[0]?.[1]({
    data: { notification: null, data: { chime: ENVELOPE } },
    error: null,
    executionInfo: { eventId: "after-reload", taskName: "reloaded" },
  });

  expect(second.sink.background).toHaveBeenCalledTimes(1);
  second.dispose();
});
