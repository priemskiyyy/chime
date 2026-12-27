import { createMockAdapter } from "src/mock/createMockAdapter";
import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NativeObservation } from "src/types/NativeObservation";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, observation, press } from "src/utils/Chime.fixture";
import { ChimeError } from "src/utils/ChimeError";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { notification } from "src/utils/notification";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

afterEach(() => vi.useRealTimers());

const schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      read: { title: "Read", execution: "background" },
      open: { title: "Open", execution: "foreground" },
    },
  }),
};

const action = (name: string): NativeInteraction => ({
  ...observation(),
  kind: "action",
  action: name,
  input: undefined,
});

test("a background action that arrives while the app is in front still runs the background handler", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const heard: string[] = [];

  await client.registerBackgroundHandler((event) => {
    if (event.kind === "action") {
      heard.push(event.interaction.action);
    }
  });
  await client.start();
  mock.interaction(action("read"));
  await flushMicrotasks();

  expect(heard).toEqual(["read"]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("without a background handler a background action is observed, and an error says that nobody handled it", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const observed: string[] = [];

  client.events.on("interaction", ({ interaction }) => {
    observed.push(interaction.type);
  });
  client.events.on("error", ({ error }) => {
    observed.push(`${error.code} ${error.operation} ${error.outcome}`);
  });
  await client.start();
  mock.interaction(action("read"));
  await flushMicrotasks();

  const missing = "BACKGROUND_HANDLER_MISSING background not-started";

  expect(observed).toEqual(["message", missing]);

  await mock.background({
    ...action("read"),
    occurrence: { id: "two", confidence: "native" },
  });

  expect(observed).toEqual(["message", missing, "message", missing]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("a push that arrives behind without a background handler is no error", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const errors: string[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  await client.start();
  await mock.background(observation());

  expect(errors).toEqual([]);
  client.dispose();
});

test("a background handler that throws on a foreground-channel action reports an error and keeps running", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const errors: string[] = [];
  let calls = 0;

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  await client.registerBackgroundHandler(() => {
    calls += 1;

    throw new Error("secret");
  });
  await client.start();
  mock.interaction(action("read"));
  await flushMicrotasks();
  mock.interaction({
    ...action("read"),
    occurrence: { id: "two", confidence: "native" },
  });
  await flushMicrotasks();

  expect(calls).toBe(2);
  expect(errors).toEqual(["NATIVE_REJECTION", "NATIVE_REJECTION"]);
  client.dispose();
});

test("a malformed or foreign payload on the background channel is announced and never dispatched", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const announced: string[] = [];
  let calls = 0;

  client.events.on("invalid", ({ error }) => {
    announced.push(error.code);
  });
  client.events.on("unrecognized", ({ reason }) => {
    announced.push(reason);
  });
  await client.registerBackgroundHandler(() => {
    calls += 1;
  });
  await mock.background(observation({ payload: "{", occurrence: null }));
  await mock.background(observation({ payload: undefined, occurrence: null }));
  await mock.background(
    observation({
      payload: '{"v":1,"type":"other","event":{"id":"x"},"data":null}',
      occurrence: null,
    }),
  );
  await mock.background({ ...action("erase"), occurrence: null });

  expect(announced).toEqual([
    "INVALID_PAYLOAD",
    "missing-envelope",
    "unknown-type",
    "INVALID_ACTION",
  ]);
  expect(calls).toBe(0);
  client.dispose();
});

test("a foreground press that arrives on the background channel is queued, and a full queue is announced", async () => {
  const mock = createMockAdapter();

  const client = new Chime({ adapter: mock.adapter, schema });
  const errors: string[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  await client.registerBackgroundHandler(() => {});

  for (let index = 0; index < 33; index += 1) {
    await mock.background(
      press({ occurrence: { id: `press-${index}`, confidence: "native" } }),
    );
  }

  expect(client.interactions.get()).toHaveLength(32);
  expect(errors).toEqual(["QUEUE_OVERFLOW"]);
  client.dispose();
});

test("disposal aborts a background handler that is still running", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const signals: AbortSignal[] = [];

  await client.registerBackgroundHandler(async (_event, context) => {
    signals.push(context.signal);
    await new Promise<void>(() => {});
  });

  const work = mock.background(observation());

  await flushMicrotasks();

  expect(signals[0]?.aborted).toBe(false);
  client.dispose();
  await work;

  expect(signals[0]?.aborted).toBe(true);
});

test("a ChimeError from the adapter while attaching for a background handler keeps its code", async () => {
  const refusal = new ChimeError({
    code: "INVALID_CONFIGURATION",
    operation: "adapter.setup",
    message: "The SDK handle is missing its messaging module.",
  });

  const client = new Chime({
    adapter: createNotificationAdapter({
      native: {},
      descriptor: {
        id: "fragile",
        operations: ["background"],
        resources: [],
        actions: { foreground: true, background: true, text: false },
      },
      acquire: () => {
        throw refusal;
      },
    }),
    schema,
  });

  expect(await client.registerBackgroundHandler(() => {})).toEqual({
    status: "failed",
    error: refusal,
  });
  client.dispose();
});

test("a failure that startup and a background registration share closes the native side once", async () => {
  const mock = createMockAdapter();

  let fail: (error: Error) => void = () => {};

  const failing = new Promise<void>((_resolve, reject) => {
    fail = reject;
  });

  mock.controls.ready = () => failing;

  const client = new Chime({ adapter: mock.adapter, schema });
  const registered = client.registerBackgroundHandler(() => {});
  const started = client.start();

  fail(new Error("secret"));

  expect(await registered).toMatchObject({ status: "failed" });
  expect(await started).toMatchObject({ status: "failed" });
  expect(mock.calls).toMatchObject({ acquire: 1, dispose: 1 });

  mock.controls.ready = () => Promise.resolve();

  expect(await client.start()).toEqual({ status: "active" });
  expect(mock.calls.acquire).toBe(2);
  client.dispose();
});

test("a background handler presents a data-only message with the content it brings, once", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const results: Promise<unknown>[] = [];

  await client.registerBackgroundHandler(async (_event, context) => {
    const first = context.present({ title: "New message" });
    const second = context.present({ title: "Ignored", body: "Ignored" });

    results.push(first, second);
    await first;
  });

  await mock.background(
    observation({
      presentation: "application-controlled",
      content: { body: "From Ada" },
    }),
  );
  await flushMicrotasks();

  expect(results[1]).toBe(results[0]);
  expect(await results[0]).toMatchObject({ status: "submitted" });
  expect(mock.submissions).toHaveLength(1);
  expect(mock.submissions[0]?.content).toEqual({
    title: "New message",
    body: "From Ada",
  });
  client.dispose();
});

test("a background present without any text is refused, and a message the provider shows is unsupported", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const codes: string[] = [];

  await client.registerBackgroundHandler(async (_event, context) => {
    const result = await context.present({ subtitle: "Only a subtitle" });

    codes.push(result.status === "failed" ? result.error.code : result.status);
  });

  await mock.background(
    observation({ presentation: "application-controlled", content: {} }),
  );
  await mock.background(
    observation({
      presentation: "provider-controlled",
      occurrence: { id: "provider-shown", confidence: "native" },
    }),
  );

  expect(codes).toEqual(["INVALID_PAYLOAD", "UNSUPPORTED_OPERATION"]);
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a dismissal on the background channel reaches passive observers and is never queued", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const observed: string[] = [];

  client.events.on("interaction", ({ interaction }) => {
    observed.push(interaction.kind);
  });
  await client.registerBackgroundHandler(() => {});
  await mock.background({
    ...observation(),
    kind: "dismiss",
    action: null,
    input: undefined,
  });

  expect(observed).toEqual(["dismiss"]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("a notification the background handler presents carries every action its type declares", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.registerBackgroundHandler(async (_event, context) => {
    await context.present();
  });
  await mock.background(
    observation({ presentation: "application-controlled" }),
  );

  expect(mock.submissions).toHaveLength(1);
  expect(mock.submissions[0]?.actions).toEqual([
    { id: "read", title: "Read", execution: "background" },
    { id: "open", title: "Open", execution: "foreground" },
  ]);
  client.dispose();
});

test("a background present with a field set to undefined keeps the provider's text", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.registerBackgroundHandler(async (_event, context) => {
    await context.present(
      Object.fromEntries([
        ["title", undefined],
        ["body", "Handler body"],
      ]),
    );
  });
  await mock.background(
    observation({
      presentation: "application-controlled",
      content: { title: "Provider title", body: "Provider body" },
    }),
  );

  expect(mock.submissions[0]?.content).toEqual({
    title: "Provider title",
    body: "Handler body",
  });
  client.dispose();
});

const expiring = (at: number) =>
  `{"v":1,"type":"message","event":{"id":"e"},"expires":{"at":${at}},"data":{"conversation":{"id":"a"}}}`;

test("a background action on a notification that has expired never reaches the handler and is refused like the foreground one", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => 2_000 });
  const heard: string[] = [];
  const errors: string[] = [];
  const observed: string[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  client.events.on("interaction", ({ interaction }) => {
    observed.push(interaction.type);
  });
  await client.registerBackgroundHandler((event) => {
    if (event.kind === "action") {
      heard.push(event.interaction.action);
    }
  });
  await client.start();
  mock.interaction({ ...action("read"), payload: expiring(1_000) });
  await mock.background({
    ...action("read"),
    payload: expiring(2_000),
    occurrence: { id: "occurrence-2", confidence: "native" },
  });
  await flushMicrotasks();

  expect(heard).toEqual([]);
  expect(errors).toEqual(["EXPIRED", "EXPIRED"]);
  expect(observed).toEqual(["message", "message"]);

  mock.interaction({
    ...action("read"),
    payload: expiring(3_000),
    occurrence: { id: "occurrence-3", confidence: "native" },
  });
  await flushMicrotasks();

  expect(heard).toEqual(["read"]);
  client.dispose();
});

test("a background push whose envelope has expired never reaches the handler and is refused as EXPIRED", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => 2_000 });
  const heard: string[] = [];
  const errors: string[] = [];
  const received: string[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  client.events.on("received", ({ notification }) => {
    received.push(notification.type);
  });
  await client.registerBackgroundHandler((event) => {
    heard.push(event.kind);
  });
  await mock.background(observation({ payload: expiring(1_000) }));
  await flushMicrotasks();

  expect(heard).toEqual([]);
  expect(errors).toEqual(["EXPIRED"]);
  expect(received).toEqual(["message"]);

  await mock.background(
    observation({
      payload: expiring(3_000),
      occurrence: { id: "occurrence-2", confidence: "native" },
    }),
  );

  expect(heard).toEqual(["received"]);
  expect(errors).toEqual(["EXPIRED"]);
  client.dispose();
});

test("a background push whose native expiry has passed never reaches the handler and is refused as EXPIRED", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => 2_000 });
  const heard: string[] = [];
  const errors: string[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  await client.registerBackgroundHandler((event) => {
    heard.push(event.kind);
  });
  await mock.background(observation({ expires: { at: 1_000 } }));
  await flushMicrotasks();

  expect(heard).toEqual([]);
  expect(errors).toEqual(["EXPIRED"]);
  client.dispose();
});

test("context.expires is the earliest of the native expiry, the envelope's and the action's", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => 1_000 });
  const seen: (number | null)[] = [];

  await client.registerBackgroundHandler((_event, context) => {
    seen.push(context.expires?.at ?? null);
  });

  const cases: [native: number | null, envelope: number | null][] = [
    [null, null],
    [5_000, null],
    [null, 3_000],
    [5_000, 3_000],
    [2_500, 3_000],
  ];

  let sequence = 0;

  for (const [native, envelope] of cases) {
    sequence += 1;

    const payload =
      envelope === null ? observation().payload : expiring(envelope);

    const occurrence: NonNullable<NativeObservation["occurrence"]> = {
      id: `occurrence-${sequence}`,
      confidence: "native",
    };

    await mock.background(
      observation({
        payload,
        occurrence,
        expires: native === null ? null : { at: native },
      }),
    );
    await mock.background({
      ...action("read"),
      payload,
      occurrence: { ...occurrence, id: `action-${sequence}` },
      expires: native === null ? null : { at: native },
    });
  }

  expect(seen).toEqual([
    null,
    null,
    5_000,
    5_000,
    3_000,
    3_000,
    3_000,
    3_000,
    2_500,
    2_500,
  ]);
  client.dispose();
});

test("a background handler's time ends at the envelope's expiry when that comes before the native one", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const errors: string[] = [];
  const signals: AbortSignal[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  await client.registerBackgroundHandler(async (_event, context) => {
    signals.push(context.signal);
    await new Promise<undefined>(() => undefined);
  });

  const work = mock.background(
    observation({
      payload: expiring(Date.now() + 10),
      expires: { at: Date.now() + 5_000 },
    }),
  );

  await vi.advanceTimersByTimeAsync(9);

  expect(errors).toEqual([]);

  await vi.advanceTimersByTimeAsync(1);
  await work;

  expect(errors).toEqual(["TIMEOUT"]);
  expect(signals.map((signal) => signal.aborted)).toEqual([true]);
  client.dispose();
});

test("a background observation of the app's own notification is observed once and never runs the handler", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const heard: string[] = [];
  const received: string[] = [];

  client.events.on("received", ({ origin }) => {
    received.push(origin);
  });
  await client.registerBackgroundHandler((event) => {
    heard.push(event.kind);
  });
  await mock.background(
    observation({
      origin: "local",
      ref: {
        id: "one",
        namespace: "default",
        owner: "mock",
        native: { id: "one" },
      },
      presentation: "application-controlled",
    }),
  );
  await mock.background(
    observation({
      occurrence: { id: "occurrence-2", confidence: "native" },
    }),
  );

  expect(received).toEqual(["local", "remote"]);
  expect(heard).toEqual(["received"]);
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a local observation without a reference is not recognised as the app's own", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const heard: string[] = [];

  await client.registerBackgroundHandler((event) => {
    heard.push(event.kind);
  });
  await mock.background(observation({ origin: "local", ref: null }));

  expect(heard).toEqual(["received"]);
  client.dispose();
});

test("a press that comes through the background slot after a failed registration waits in the queue", async () => {
  const mock = createMockAdapter();

  const adapter: typeof mock.adapter = {
    ...mock.adapter,
    acquire: (context) => ({
      ...mock.adapter.acquire(context),
      background: () => Promise.reject(new Error("no background mode")),
    }),
  };

  const client = new Chime({ adapter, schema });
  const received: string[] = [];

  client.events.on("received", () => {
    received.push("received");
  });
  await client.start();

  expect(await client.registerBackgroundHandler(() => {})).toMatchObject({
    status: "failed",
  });

  await mock.raw.sinks[0]?.background(press());
  await mock.raw.sinks[0]?.background(observation());

  expect(client.interactions.get()).toMatchObject([
    { kind: "press", state: "pending" },
  ]);
  expect(received).toEqual([]);
  client.dispose();
});
