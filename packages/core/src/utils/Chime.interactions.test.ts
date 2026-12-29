import { createMockAdapter } from "src/mock/createMockAdapter";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, observation, press } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { notification } from "src/utils/notification";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      open: { title: "Open", execution: "foreground" },
      mark: { title: "Mark", execution: "background" },
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z
          .string()
          .trim()
          .transform((text) => text.length),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};

afterEach(() => vi.useRealTimers());

test("foreground action idempotency distinguishes actions and namespaces", async () => {
  const keys: (string | undefined)[] = [];

  for (const namespace of ["first", "second"]) {
    const mock = createMockAdapter();
    const client = new Chime({ adapter: mock.adapter, schema, namespace });

    client.interactions.consume(
      (_interaction, context) => {
        keys.push(context.idempotency?.key);

        return undefined;
      },
      { ready: true },
    );
    await client.start();
    mock.interaction({
      ...observation(),
      kind: "action",
      action: "open",
      input: undefined,
    });
    mock.interaction({
      ...observation(),
      kind: "action",
      action: "reply",
      input: "Hello",
    });
    await flushMicrotasks();
    client.dispose();
  }

  expect(keys).toHaveLength(4);
  expect(keys).not.toContain(undefined);
  expect(new Set(keys).size).toBe(4);
});

test("a consumer and a background handler receive only the signal, the key and, for background, the expiry and presenter", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const consumed: string[][] = [];
  const background: string[][] = [];

  client.interactions.consume(
    (_interaction, context) => {
      consumed.push(Object.keys(context).sort());
    },
    { ready: true, scope: "session" },
  );
  await client.registerBackgroundHandler((_event, context) => {
    background.push(Object.keys(context).sort());
  });
  await client.start();
  mock.interaction(press());
  await mock.background(observation());
  await flushMicrotasks();

  expect(consumed).toEqual([["idempotency", "signal"]]);
  expect(background).toEqual([["expires", "idempotency", "present", "signal"]]);
  client.dispose();
});

test("an occurrence that the adapter only guessed gives the handler no idempotency key", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const keys: unknown[] = [];

  client.interactions.consume(
    (_interaction, context) => {
      keys.push(context.idempotency);
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(
    press({ occurrence: { id: "tray-1", confidence: "heuristic" } }),
  );
  mock.interaction(press({ occurrence: null }));
  await flushMicrotasks();

  expect(keys).toEqual([null, null]);
  client.dispose();
});

test("background action idempotency distinguishes actions on one notification", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: {
      message: notification({
        schema: z.object({ conversation: z.object({ id: z.string() }) }),
        actions: {
          mark: { title: "Mark", execution: "background" },
          archive: { title: "Archive", execution: "background" },
        },
      }),
    },
  });

  const keys: (string | undefined)[] = [];

  await client.registerBackgroundHandler((_event, context) => {
    keys.push(context.idempotency?.key);
  });

  for (const action of ["mark", "archive"]) {
    await mock.background({
      ...observation(),
      kind: "action",
      action,
      input: undefined,
    });
  }

  client.dispose();

  expect(keys).toHaveLength(2);
  expect(keys).not.toContain(undefined);
  expect(new Set(keys).size).toBe(2);
});

test("background receipts preserve the same immutable content as passive events", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const titles: (string | undefined)[] = [];
  const frozen: boolean[] = [];

  client.events.on("received", ({ notification }) => {
    titles.push(notification.content.title);
    frozen.push(Object.isFrozen(notification));
    frozen.push(Object.isFrozen(notification.content));
  });
  await client.registerBackgroundHandler((event) => {
    if (event.kind !== "received") {
      return;
    }

    titles.push(event.notification.content.title);
    frozen.push(Object.isFrozen(event.notification));
    frozen.push(Object.isFrozen(event.notification.content));
  });
  await mock.background(observation());
  client.dispose();

  expect(titles).toEqual(["New message", "New message"]);
  expect(frozen).toEqual([true, true, true, true]);
});

test("action input is transformed once and dismissals only reach passive observers", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const handled: (number | undefined)[] = [];
  const observed: string[] = [];

  client.events.on("interaction", ({ interaction }) => {
    observed.push(interaction.kind);
  });
  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.input);

      return undefined;
    },
    { ready: true },
  );
  await client.start();
  mock.interaction({
    ...observation(),
    kind: "action",
    action: "reply",
    input: "  hello  ",
  });
  mock.interaction({
    ...observation(),
    kind: "dismiss",
    action: null,
    input: undefined,
  });
  await flushMicrotasks();

  expect(handled).toEqual([5]);
  expect(observed).toEqual(["action", "dismiss"]);
  expect(client.interactions.get()).toEqual([]);

  mock.interaction({
    ...observation(),
    kind: "action",
    action: "open",
    input: "unexpected",
  });
  mock.interaction({
    ...observation(),
    kind: "action",
    action: "reply",
    input: undefined,
  });
  mock.interaction(press({ payload: "{" }));
  mock.interaction(press({ payload: undefined }));

  expect(handled).toEqual([5]);
  client.dispose();
});

test("handler failures remain inspectable and an explicit retry or discard resolves them", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  let attempt = 0;

  const consumer = client.interactions.consume(
    () => {
      attempt += 1;

      if (attempt === 1) {
        throw new Error("handler failed");
      }
    },
    { ready: true },
  );

  expect(() =>
    client.interactions.consume(() => undefined, { ready: true }),
  ).toThrow(expect.objectContaining({ code: "INTERACTION_CONSUMER_CONFLICT" }));
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  const id = client.interactions.get()[0]?.id;

  if (id === undefined) {
    throw new Error("Failed work must remain.");
  }

  expect(client.interactions.get()[0]).toMatchObject({
    state: "failed",
    reason: "HANDLER_FAILED",
  });
  expect(await client.interactions.retry(id)).toEqual({ status: "pending" });
  await flushMicrotasks();

  expect(attempt).toBe(2);
  expect(client.interactions.get()).toEqual([]);
  consumer.dispose();
  consumer.update({ ready: true });
  consumer.dispose();
  mock.interaction(press({ occurrence: null }));

  const pending = client.interactions.get()[0]?.id;

  if (pending === undefined) {
    throw new Error("A pending record must be available.");
  }

  expect(await client.interactions.discard(pending)).toEqual({
    status: "discarded",
  });
  client.dispose();

  expect(() =>
    client.interactions.consume(() => undefined, { ready: true }),
  ).toThrow(expect.objectContaining({ code: "DISPOSED" }));
  expect(await client.interactions.retry(id)).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(await client.interactions.discard(id)).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
});

test("an uncertain interaction keeps its idempotency key when its consumer is replaced", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, namespace: "app" });
  const pending = createDeferred<undefined>();
  const keys: (string | undefined)[] = [];

  const first = client.interactions.consume(
    (_interaction, context) => {
      keys.push(context.idempotency?.key);

      return pending.promise;
    },
    { ready: true },
  );

  await client.start();
  mock.interaction(press());
  first.dispose();
  pending.resolve(undefined);
  await flushMicrotasks();

  const record = client.interactions.get()[0];

  if (record === undefined) {
    throw new Error("The interrupted interaction must remain.");
  }

  expect(record).toMatchObject({
    state: "uncertain",
    reason: "OUTCOME_UNKNOWN",
  });

  client.interactions.consume(
    (_interaction, context) => {
      keys.push(context.idempotency?.key);

      return undefined;
    },
    { ready: true },
  );
  await flushMicrotasks();

  expect(keys).toHaveLength(1);
  expect(await client.interactions.retry(record.id)).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  expect(
    await client.interactions.retry(record.id, { uncertain: true }),
  ).toEqual({ status: "pending" });
  await flushMicrotasks();

  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeDefined();
  expect(keys[1]).toBe(keys[0]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("a repeated native occurrence is admitted once and a discarded record is gone for good", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  mock.interaction(press());
  mock.interaction(press());

  expect(client.interactions.get()).toHaveLength(1);

  const id = client.interactions.get()[0]?.id;

  if (id === undefined) {
    throw new Error("The press must be queued.");
  }

  expect(await client.interactions.retry(id)).toMatchObject({
    status: "failed",
    error: { code: "NOT_CURRENT" },
  });
  expect(await client.interactions.discard(id)).toEqual({
    status: "discarded",
  });
  expect(client.interactions.get()).toEqual([]);
  expect(await client.interactions.discard(id)).toMatchObject({
    status: "failed",
    error: { code: "NOT_CURRENT" },
  });
  expect((await client.interactions.retry(id)).status).toBe("failed");
  client.dispose();
});

test("queue capacity and expiry bound retained work without interrupting an active attempt", async () => {
  const mock = createMockAdapter();
  const day = 86_400_000;
  let now = 1000;

  const client = new Chime({ adapter: mock.adapter, schema, now: () => now });
  const errors: string[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  await client.start();

  for (let index = 0; index < 32; index += 1) {
    mock.interaction(
      press({ occurrence: { id: `press-${index}`, confidence: "native" } }),
    );
  }

  expect(client.interactions.get()).toHaveLength(32);
  expect(errors).toEqual([]);

  mock.interaction(
    press({ occurrence: { id: "overflow", confidence: "native" } }),
  );

  expect(errors).toEqual(["QUEUE_OVERFLOW"]);
  expect(client.interactions.get()).toHaveLength(32);

  now = 1001 + day;
  mock.interaction(
    press({ occurrence: { id: "three", confidence: "native" } }),
  );

  expect(client.interactions.get()).toHaveLength(1);
  expect(client.interactions.get()[0]?.captured.at).toBe(1001 + day);

  now = 1002 + 2 * day;

  const handler = vi.fn(() => undefined);

  client.interactions.consume(handler, { ready: true });

  expect(handler).not.toHaveBeenCalled();
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("deadline expiry aborts the consumer and never accepts a late success", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const pending = createDeferred<undefined>();

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    interactions: { timeout: 10 },
  });

  const signals: AbortSignal[] = [];

  client.interactions.consume(
    (_interaction, context) => {
      signals.push(context.signal);

      return pending.promise;
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await vi.advanceTimersByTimeAsync(10);

  expect(client.interactions.get()[0]?.state).toBe("uncertain");
  expect(signals[0]?.aborted).toBe(true);
  pending.resolve(undefined);
  await flushMicrotasks();

  expect(client.interactions.get()[0]?.state).toBe("uncertain");
  client.dispose();
});

test("foreground decisions run once per native occurrence and expired control cannot present", async () => {
  const mock = createMockAdapter();

  const policy = vi.fn(
    () => ({ action: "present" }) satisfies { action: "present" },
  );

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    foreground: policy,
    now: () => 2000,
  });

  await client.start();
  mock.foreground(observation({ presentation: "application-controlled" }));
  mock.foreground(observation({ presentation: "application-controlled" }));
  await flushMicrotasks();

  expect(policy).toHaveBeenCalledOnce();
  expect(mock.submissions).toHaveLength(1);

  const local = mock.submissions[0];

  if (local === undefined) {
    throw new Error("Expected local presentation.");
  }

  expect(
    mock.foreground(
      observation({
        payload: local.envelope,
        ref: local.ref,
        origin: "local",
        occurrence: null,
        presentation: "application-controlled",
      }),
    ),
  ).toBe("permit-original");
  expect(policy).toHaveBeenCalledOnce();
  expect(
    mock.foreground(observation({ occurrence: null, expires: { at: 1000 } })),
  ).toBe("suppress-original");
  expect(
    mock.foreground(
      observation({
        occurrence: null,
        payload:
          '{"v":1,"type":"message","event":{"id":"expired"},"expires":{"at":1000},"data":{"conversation":{"id":"one"}}}',
      }),
    ),
  ).toBe("suppress-original");
  client.dispose();
});

test("no two presses get the same interaction id, not even from the next Chime", async () => {
  const mock = createMockAdapter();
  const ids: string[] = [];

  for (let run = 0; run < 2; run += 1) {
    const client = new Chime({ adapter: mock.adapter, schema });

    await client.start();

    for (const id of ["one", "two"]) {
      mock.interaction(press({ occurrence: { id, confidence: "native" } }));
    }

    ids.push(...client.interactions.get().map(({ id }) => id));
    client.dispose();
  }

  expect(ids).toHaveLength(4);
  expect(new Set(ids).size).toBe(4);
});

test("automatic presentation IDs do not replace an earlier runtime's notifications", async () => {
  const mock = createMockAdapter();

  const first = new Chime({
    adapter: mock.adapter,
    schema,
    foreground: () => ({ action: "present" }),
  });

  await first.start();
  mock.foreground(observation({ presentation: "application-controlled" }));
  await flushMicrotasks();
  first.dispose();

  const second = new Chime({
    adapter: mock.adapter,
    schema,
    foreground: () => ({ action: "present" }),
  });

  await second.start();
  mock.foreground(observation({ presentation: "application-controlled" }));
  await flushMicrotasks();

  expect(mock.submissions).toHaveLength(2);
  expect(mock.submissions[0]?.ref.native.id).not.toBe(
    mock.submissions[1]?.ref.native.id,
  );
  second.dispose();
});

test("background actions and receipts are separate, bounded and never run foreground policy", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();

  const policy = vi.fn(
    () => ({ action: "present" }) satisfies { action: "present" },
  );

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    foreground: policy,
  });

  const signals: AbortSignal[] = [];
  const errors: string[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  await client.registerBackgroundHandler(async (event, context) => {
    signals.push(context.signal);

    if (event.kind === "action") {
      expect(await context.present()).toMatchObject({
        status: "failed",
        error: { code: "UNSUPPORTED_OPERATION" },
      });

      return;
    }

    await new Promise<undefined>(() => undefined);
  });

  const work = mock.background(
    observation({ expires: { at: Date.now() + 10 } }),
  );

  await vi.advanceTimersByTimeAsync(10);
  await work;
  await mock.background(observation());
  await mock.background({
    ...observation(),
    kind: "action",
    action: "mark",
    input: undefined,
  });

  expect(signals).toHaveLength(2);
  expect(signals.every((signal) => signal.aborted)).toBe(true);
  expect(errors).toEqual(["TIMEOUT"]);
  expect(policy).not.toHaveBeenCalled();
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("the interaction event of a foreground action fires with the interaction already queued", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const queued: number[] = [];

  client.events.on("interaction", () => {
    queued.push(client.interactions.get().length);
  });
  await client.start();
  mock.interaction({
    ...observation(),
    kind: "action",
    action: "open",
    input: undefined,
  });
  await flushMicrotasks();

  expect(queued).toEqual([1]);
  client.dispose();
});

test("the interaction event of a background action fires before its handler settles", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const release = createDeferred<undefined>();
  const order: string[] = [];

  client.events.on("interaction", () => {
    order.push("event");
  });
  await client.start();
  await client.registerBackgroundHandler(async () => {
    order.push("handler");
    await release.promise;
  });
  mock.interaction({
    ...observation(),
    kind: "action",
    action: "mark",
    input: undefined,
  });
  await flushMicrotasks();

  expect(order).toEqual(["event", "handler"]);
  release.resolve(undefined);
  client.dispose();
});
