import { createMockAdapter } from "src/mock/createMockAdapter";
import type { AdapterSink } from "src/types/AdapterSink";
import type { MockEndpoint } from "src/types/MockEndpoint";
import type { NativeResult } from "src/types/NativeResult";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationRef } from "src/types/NotificationRef";
import type { SubmissionResult } from "src/types/SubmissionResult";
import { Chime } from "src/utils/Chime";
import {
  createRejectable,
  flushMicrotasks,
  observation,
  press,
} from "src/utils/Chime.fixture";
import { ChimeError } from "src/utils/ChimeError";
import { createDeferred } from "src/utils/common/createDeferred";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

const request = {
  id: "one",
  type: "message",
  data: { conversation: { id: "one" } },
  content: { title: "Hello" },
} satisfies Parameters<Chime<typeof schema, NotificationAdapter>["display"]>[0];

afterEach(() => vi.useRealTimers());

test("disposal by an active status observer cannot resolve startup as active", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  client.status.subscribe(() => {
    if (client.status.get().state === "active") {
      client.dispose();
    }
  });

  expect(await client.start()).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(client.status.get().state).toBe("disposed");
});

test("cancellation and deadlines settle queued callers without starting native work", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const pending = createDeferred<NativeResult<NotificationRef>>();

  mock.controls.display = () => pending.promise;

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  const first = client.display(request, { timeout: 1000 });
  const controller = new AbortController();
  const results: SubmissionResult[] = [];

  const cancelled = client
    .display(request, { signal: controller.signal })
    .then((result) => results.push(result));

  const expired = client
    .display(request, { timeout: 10 })
    .then((result) => results.push(result));

  controller.abort();
  await vi.advanceTimersByTimeAsync(10);

  expect(results).toMatchObject([
    { status: "failed", error: { code: "CANCELLED", outcome: "not-started" } },
    { status: "failed", error: { code: "TIMEOUT", outcome: "not-started" } },
  ]);
  pending.resolve({
    status: "accepted",
    value: {
      namespace: "default",
      owner: "mock",
      id: "one",
      native: { id: "one" },
    },
  });
  await Promise.all([first, cancelled, expired]);

  expect(mock.submissions).toHaveLength(1);
  client.dispose();
});

test("a handler that presents after the native side was closed is told the runtime is not started", async () => {
  const mock = createMockAdapter();
  const gate = createDeferred<void>();
  const failure = createRejectable<void>();
  const outcomes: SubmissionResult[] = [];

  const adapter: typeof mock.adapter = {
    ...mock.adapter,
    acquire: (context) => ({
      ...mock.adapter.acquire(context),
      background: () => failure.promise,
    }),
  };

  const client = new Chime({ adapter, schema });

  const registered = client.registerBackgroundHandler(
    async (_event, context) => {
      await gate.promise;
      outcomes.push(await context.present({ title: "Late" }));
    },
  );

  const delivered = mock.raw.sinks[0]?.background(
    observation({ presentation: "application-controlled" }),
  );

  failure.reject(
    new ChimeError({ code: "OWNERSHIP_CONFLICT", operation: "background" }),
  );
  await registered;
  gate.resolve();
  await delivered;

  expect(outcomes).toMatchObject([
    {
      status: "failed",
      error: { code: "RUNTIME_NOT_STARTED", operation: "presentation" },
    },
  ]);
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("background-only boot can present once and returns the same reservation", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const outcomes: SubmissionResult[] = [];

  await client.registerBackgroundHandler(async (_event, context) => {
    const first = context.present();

    expect(context.present()).toBe(first);
    outcomes.push(await first);
  });
  await mock.background(
    observation({
      presentation: "application-controlled",
    }),
  );

  expect(outcomes[0]?.status).toBe("submitted");
  expect(mock.submissions).toHaveLength(1);
  expect(client.status.get().state).toBe("idle");
  client.dispose();
});

test("a background deadline prevents presentation after native readiness arrives late", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const ready = createDeferred<undefined>();

  mock.controls.ready = () => ready.promise;

  const client = new Chime({ adapter: mock.adapter, schema });
  const outcomes: SubmissionResult[] = [];

  const registered = client.registerBackgroundHandler(
    async (_event, context) => {
      outcomes.push(await context.present());
    },
  );

  const background = mock.background(
    observation({
      presentation: "application-controlled",
      expires: { at: Date.now() + 10 },
    }),
  );

  await vi.advanceTimersByTimeAsync(10);
  await background;
  ready.resolve(undefined);
  await registered;
  await flushMicrotasks();
  client.dispose();

  expect(mock.submissions).toEqual([]);
  expect(outcomes).toMatchObject([
    { status: "failed", error: { outcome: "not-started" } },
  ]);
});

test("a presentation that waited for readiness past its deadline on the injected clock never starts", async () => {
  let time = 1_000;

  const mock = createMockAdapter();
  const ready = createDeferred<undefined>();

  mock.controls.ready = () => ready.promise;

  const client = new Chime({ adapter: mock.adapter, schema, now: () => time });
  const outcomes: SubmissionResult[] = [];

  const registered = client.registerBackgroundHandler(
    async (_event, context) => {
      outcomes.push(await context.present());
    },
  );

  const background = mock.background(
    observation({
      presentation: "application-controlled",
      expires: { at: 6_000 },
    }),
  );

  await flushMicrotasks();
  time += 10_000;
  ready.resolve(undefined);
  await registered;
  await background;
  client.dispose();

  expect(mock.submissions).toEqual([]);
  expect(outcomes).toMatchObject([
    { status: "failed", error: { code: "TIMEOUT", outcome: "not-started" } },
  ]);
});

test("background capture admits a foreground press and settles the callback", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.registerBackgroundHandler(() => undefined);
  await mock.background(press());

  expect(client.interactions.get()).toMatchObject([
    { state: "pending", attempts: 0 },
  ]);
  client.dispose();
});

test("a failed startup generation cannot dispatch after a successful retry", async () => {
  const mock = createMockAdapter();

  mock.controls.ready = () => Promise.reject(new Error("not ready"));

  const client = new Chime({ adapter: mock.adapter, schema });
  const received: string[] = [];

  client.events.on("received", ({ notification }) => {
    received.push(notification.type);
  });

  expect((await client.start()).status).toBe("failed");

  const stale = mock.raw.sinks[0];

  mock.controls.ready = () => Promise.resolve(undefined);
  await client.start();
  stale?.foreground(observation());
  stale?.interaction(press());

  expect(received).toEqual([]);
  expect(client.interactions.get()).toEqual([]);
  mock.receive(observation());

  expect(received).toEqual(["message"]);
  client.dispose();
});

test("failed background acquisition releases its claims and cannot keep dispatching", async () => {
  const mock = createMockAdapter();

  const adapter: typeof mock.adapter = {
    ...mock.adapter,
    acquire: (context) => {
      const connection = mock.adapter.acquire(context);

      return {
        ...connection,
        background: () => {
          throw new ChimeError({
            code: "OWNERSHIP_CONFLICT",
            operation: "background",
          });
        },
      };
    },
  };

  const client = new Chime({ adapter, schema });
  const handler = vi.fn(() => undefined);

  expect(await client.registerBackgroundHandler(handler)).toMatchObject({
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  });
  await mock.raw.sinks[0]?.background(observation());

  expect(handler).not.toHaveBeenCalled();
  expect(mock.calls.dispose).toBe(1);

  const replacement = new Chime({ adapter: mock.adapter, schema });

  expect((await replacement.start()).status).toBe("active");
  replacement.dispose();
  client.dispose();
});

test("a sink handed to an acquisition that threw cannot reach the runtime", async () => {
  const mock = createMockAdapter();
  const received: string[] = [];
  let stale: AdapterSink<MockEndpoint> | undefined;

  const adapter: typeof mock.adapter = {
    ...mock.adapter,
    acquire: (context) => {
      stale = context.sink;

      throw new ChimeError({
        code: "OWNERSHIP_CONFLICT",
        operation: "acquire",
      });
    },
  };

  const client = new Chime({ adapter, schema });

  client.events.on("received", ({ notification }) => {
    received.push(notification.type);
  });

  expect(await client.start()).toMatchObject({
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  });
  expect(stale?.foreground(observation())).toBe("suppress-original");
  expect(received).toEqual([]);
  client.dispose();
});

test("a clock that is set back while a presentation waits for readiness does not stretch its deadline", async () => {
  vi.useFakeTimers();

  let time = 3_600_000;

  const mock = createMockAdapter();
  const ready = createDeferred<undefined>();

  mock.controls.ready = () => ready.promise;
  mock.controls.display = () =>
    createDeferred<NativeResult<NotificationRef>>().promise;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    now: () => time,
    foreground: () => ({ action: "present" }),
    diagnostics: { history: 5 },
  });

  const started = client.start();

  mock.receive(observation({ presentation: "application-controlled" }));
  time = 0;
  ready.resolve(undefined);
  await started;
  await vi.advanceTimersByTimeAsync(10_000);

  expect(client.diagnostics.get().history.map(({ code }) => code)).toEqual([
    "operation.unknown",
  ]);
  client.dispose();
});
