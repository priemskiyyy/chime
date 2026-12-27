import { Chime, notification } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import {
  fakeExpo,
  fakeExpoContext,
  fakeExpoNotification,
} from "src/fakeExpo.fixture";
import type { ExpoTaskManagerLike } from "src/types/ExpoTaskManagerLike";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

test("defines background work synchronously and reuses its fenced task slot", async () => {
  const fake = fakeExpo();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  const adapter = expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    background: { manager, task: { id: "app.notifications" } },
  });

  const first = new Chime({ adapter, schema: {} });
  const registered = first.registerBackgroundHandler(() => undefined);

  expect(manager.defineTask).toHaveBeenCalledTimes(1);
  await registered;
  first.dispose();

  const second = new Chime({ adapter, schema: {} });

  await second.registerBackgroundHandler(() => undefined);

  expect(manager.defineTask).toHaveBeenCalledTimes(1);
  expect(fake.sdk.registerTaskAsync).toHaveBeenCalledTimes(2);
  second.dispose();
});

test("the one task definition runs the newest runtime and a disposed one stays silent", async () => {
  const fake = fakeExpo();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  const adapter = expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    background: { manager, task: { id: "app.notifications" } },
  });

  const schema = { message: z.string() };
  const seen: string[] = [];
  const first = new Chime({ adapter, schema });

  await first.registerBackgroundHandler(() => {
    seen.push("first");
  });
  first.dispose();

  const second = new Chime({ adapter, schema });

  await second.registerBackgroundHandler(() => {
    seen.push("second");
  });

  const body = {
    data: {
      notification: null,
      data: { chime: fakeExpoNotification().request.content.data?.chime },
    },
    error: null,
    executionInfo: { eventId: "event", taskName: "app.notifications" },
  };

  await manager.defineTask.mock.calls[0]?.[1](body);

  expect(seen).toEqual(["second"]);

  second.dispose();
  await manager.defineTask.mock.calls[0]?.[1]({
    ...body,
    executionInfo: { ...body.executionInfo, eventId: "late" },
  });

  expect(seen).toEqual(["second"]);
});

test("TaskManager dispatch is installed before definition and parses Android dataString once", async () => {
  const fake = fakeExpo();
  const defined = new Set<string>();

  const payload = {
    notification: null,
    data: {
      dataString: JSON.stringify(fakeExpoNotification().request.content.data),
    },
  };

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>((name, handler) => {
      defined.add(name);
      Promise.resolve(
        handler({
          data: payload,
          error: null,
          executionInfo: { eventId: "early", taskName: name },
        }),
      ).catch(() => undefined);
    }),
    isTaskDefined: (name: string) => defined.has(name),
  };

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
      background: { manager, task: { id: "notifications" } },
    }),
    schema: { message: z.string() },
  });

  const received: string[] = [];
  const errors: string[] = [];

  client.events.on("error", ({ error }) => errors.push(error.code));
  await client.registerBackgroundHandler((event) => {
    received.push(event.kind);
  });

  expect(received).toEqual(["received"]);

  const handler = manager.defineTask.mock.calls[0]?.[1];

  await handler?.({
    data: { notification: null, data: { dataString: "{" } },
    error: null,
    executionInfo: { eventId: "bad", taskName: "notifications" },
  });
  await handler?.({
    data: payload,
    error: { code: 1, message: "native task failed" },
    executionInfo: { eventId: "error", taskName: "notifications" },
  });
  await handler?.({
    data: {
      notification: fakeExpoNotification(),
      actionIdentifier: fake.sdk.DEFAULT_ACTION_IDENTIFIER,
    },
    error: null,
    executionInfo: { eventId: "press", taskName: "notifications" },
  });

  expect(client.interactions.get()).toHaveLength(1);
  expect(received).toEqual(["received"]);
  expect(errors).toEqual(["NATIVE_REJECTION"]);
  client.dispose();
  await handler?.({
    data: payload,
    error: null,
    executionInfo: { eventId: "late", taskName: "notifications" },
  });

  expect(received).toEqual(["received"]);
});

test("task definition conflicts fail without claiming an application-owned task", async () => {
  const fake = fakeExpo();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: () => true,
  };

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
      background: { manager, task: { id: "owned" } },
    }),
    schema: {},
  });

  expect((await client.registerBackgroundHandler(() => undefined)).status).toBe(
    "failed",
  );
  expect(manager.defineTask).not.toHaveBeenCalled();
  client.dispose();
});

test("a registration aborted before the task was defined leaves no slot that skips the definition", async () => {
  const fake = fakeExpo();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  const adapter = expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    background: { manager, task: { id: "aborted" } },
  });

  const aborted = fakeExpoContext();
  const connection = adapter.acquire(aborted.context);

  aborted.dispose();
  await connection.background?.();

  expect(manager.defineTask).not.toHaveBeenCalled();
  expect(fake.sdk.registerTaskAsync).not.toHaveBeenCalled();

  const live = fakeExpoContext();

  await adapter.acquire(live.context).background?.();

  expect(manager.defineTask).toHaveBeenCalledTimes(1);
  expect(fake.sdk.registerTaskAsync).toHaveBeenCalledWith("aborted");
  live.dispose();
});

test("a failed task definition is released so the next registration defines it again", async () => {
  const fake = fakeExpo();

  const manager = {
    defineTask: vi
      .fn<ExpoTaskManagerLike["defineTask"]>()
      .mockImplementationOnce(() => {
        throw new Error("native module unavailable");
      }),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  const adapter = expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    background: { manager, task: { id: "retry" } },
  });

  const first = fakeExpoContext();

  await expect(adapter.acquire(first.context).background?.()).rejects.toThrow(
    "native module unavailable",
  );
  first.dispose();

  const second = fakeExpoContext();

  await adapter.acquire(second.context).background?.();

  expect(manager.defineTask).toHaveBeenCalledTimes(2);
  expect(fake.sdk.registerTaskAsync).toHaveBeenCalledTimes(1);
  second.dispose();
});

test("a rejected native registration is reported and the defined task is reused on retry", async () => {
  const fake = fakeExpo();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  fake.sdk.registerTaskAsync.mockRejectedValueOnce(new Error("rejected"));

  const adapter = expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    background: { manager, task: { id: "register" } },
  });

  const first = fakeExpoContext();

  await expect(adapter.acquire(first.context).background?.()).rejects.toThrow(
    "rejected",
  );
  first.dispose();

  const second = fakeExpoContext();

  await adapter.acquire(second.context).background?.();

  expect(manager.defineTask).toHaveBeenCalledTimes(1);
  expect(fake.sdk.registerTaskAsync).toHaveBeenCalledTimes(2);
  second.dispose();
});

test("disposal while the task manager is asked about the task leaves no slot that skips the definition", async () => {
  const fake = fakeExpo();
  const first = fakeExpoContext();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(),
    isTaskDefined: vi
      .fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false)
      .mockImplementationOnce(() => {
        first.dispose();

        return false;
      }),
  };

  const adapter = expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    background: { manager, task: { id: "reentrant" } },
  });

  await adapter.acquire(first.context).background?.();

  expect(manager.defineTask).not.toHaveBeenCalled();

  const second = fakeExpoContext();

  await adapter.acquire(second.context).background?.();

  expect(manager.defineTask).toHaveBeenCalledTimes(1);
  second.dispose();
});

test("disposal while the task is being defined does not register it natively", async () => {
  const fake = fakeExpo();
  const subject = fakeExpoContext();

  const manager = {
    defineTask: vi.fn<ExpoTaskManagerLike["defineTask"]>(() => {
      subject.dispose();
    }),
    isTaskDefined: vi.fn<ExpoTaskManagerLike["isTaskDefined"]>(() => false),
  };

  await expo({
    sdk: fake.sdk,
    platform: "android",
    push: { service: "native" },
    background: { manager, task: { id: "defining" } },
  })
    .acquire(subject.context)
    .background?.();

  expect(manager.defineTask).toHaveBeenCalledTimes(1);
  expect(fake.sdk.registerTaskAsync).not.toHaveBeenCalled();
});

afterEach(() => {
  vi.useRealTimers();
});

test("a background action keeps its whole budget, not the foreground presentation window", async () => {
  vi.useFakeTimers();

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
      background: { manager, task: { id: "budget" } },
    }),
    schema: {
      message: notification({
        schema: z.string(),
        actions: {
          reply: {
            title: "Reply",
            execution: "background",
            input: z.string(),
            text: { placeholder: "Reply", submit: "Send" },
          },
        },
      }),
    },
  });

  const aborted: boolean[] = [];
  const errors: string[] = [];

  client.events.on("error", ({ error }) => errors.push(error.code));
  await client.registerBackgroundHandler(async (_event, { signal }) => {
    await new Promise((resolve) => setTimeout(resolve, 6000));
    aborted.push(signal.aborted);
  });

  const running = manager.defineTask.mock.calls[0]?.[1]({
    data: {
      notification: fakeExpoNotification(),
      actionIdentifier: "reply",
      userText: "later",
    },
    error: null,
    executionInfo: { eventId: "reply", taskName: "budget" },
  });

  await vi.advanceTimersByTimeAsync(7000);
  await running;

  expect(errors).toEqual([]);
  expect(aborted).toEqual([false]);
  client.dispose();
});
