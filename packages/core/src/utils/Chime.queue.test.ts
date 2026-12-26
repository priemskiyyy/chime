import { expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, press } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

const expiring = (at: number) =>
  `{"v":1,"type":"message","event":{"id":"e"},"expires":{"at":${at}},"data":{"conversation":{"id":"a"}}}`;

test("a press for a notification that has already expired is refused at the door", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => 2_000 });
  const errors: string[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error.code);
  });
  await client.start();
  mock.interaction(press({ payload: expiring(1_000) }));

  expect(errors).toEqual(["EXPIRED"]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

const DAY = 86_400_000;

test("a parked interaction that outlives its day cannot be retried and leaves the queue", async () => {
  const mock = createMockAdapter();
  let time = 1_000;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    now: () => time,
  });

  client.interactions.consume(
    () => {
      throw new Error("handler failed");
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  const record = client.interactions.get()[0];

  expect(record).toMatchObject({ state: "failed", reason: "HANDLER_FAILED" });

  time = 1_000 + DAY;

  expect(await client.interactions.retry(record?.id ?? "")).toMatchObject({
    status: "failed",
    error: { code: "EXPIRED" },
  });
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

const createExpiring = async (consumed: boolean) => {
  const mock = createMockAdapter();
  const codes: string[] = [];
  let time = 1_000;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    now: () => time,
  });

  client.diagnostics.on((event) => {
    codes.push(event.code);
  });

  if (consumed) {
    client.interactions.consume(
      () => {
        throw new Error("handler failed");
      },
      { ready: true },
    );
  }

  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  return {
    mock,
    client,
    codes,
    pass: () => {
      time += DAY;
    },
  };
};

test("an interaction that expires in the queue is reported once when the consumer reaches it", async () => {
  const { client, codes, pass } = await createExpiring(false);
  const handler = vi.fn(() => undefined);

  pass();
  client.interactions.consume(handler, { ready: true });

  expect(handler).not.toHaveBeenCalled();
  expect(client.interactions.get()).toEqual([]);
  expect(codes).toEqual(["interaction.expired"]);
  client.dispose();
});

test("a parked interaction that expires is reported when a new one arrives and sweeps it out", async () => {
  const { mock, client, codes, pass } = await createExpiring(true);

  pass();
  mock.interaction(
    press({ occurrence: { id: "later", confidence: "native" } }),
  );
  await flushMicrotasks();

  expect(codes).toEqual([
    "interaction.failed",
    "interaction.expired",
    "interaction.failed",
  ]);
  expect(client.interactions.get()).toHaveLength(1);
  client.dispose();
});

test("a parked interaction that expires is reported when a retry finds it expired", async () => {
  const { client, codes, pass } = await createExpiring(true);
  const id = client.interactions.get()[0]?.id ?? "";

  pass();

  expect(await client.interactions.retry(id)).toMatchObject({
    status: "failed",
    error: { code: "EXPIRED" },
  });
  expect(codes).toEqual(["interaction.failed", "interaction.expired"]);
  client.dispose();
});

test("after disposal the queue answers every request as disposed", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  client.interactions.consume(
    () => {
      throw new Error("handler failed");
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  const id = client.interactions.get()[0]?.id ?? "";

  client.dispose();

  expect(await client.interactions.retry(id)).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(await client.interactions.discard(id)).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(() => client.interactions.consume(() => {}, { ready: true })).toThrow(
    expect.objectContaining({ code: "DISPOSED" }),
  );
});

test("a failed interaction is discarded by its id and leaves the queue", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  client.interactions.consume(
    () => {
      throw new Error("handler failed");
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  const id = client.interactions.get()[0]?.id ?? "";

  expect(client.interactions.get()).toHaveLength(1);
  expect(await client.interactions.discard(id)).toEqual({
    status: "discarded",
  });
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("subscribers hear every change to the queue, and an unknown record is not current", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const states: string[] = [];

  client.interactions.subscribe(() => {
    states.push(
      client.interactions
        .get()
        .map((record) => record.state)
        .join(),
    );
  });
  client.interactions.consume(() => {}, { ready: true });
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(states).toEqual(["pending", "handling", ""]);
  expect(await client.interactions.retry("missing")).toMatchObject({
    status: "failed",
    error: { code: "NOT_CURRENT" },
  });
  expect(await client.interactions.discard("missing")).toMatchObject({
    status: "failed",
    error: { code: "NOT_CURRENT" },
  });
  client.dispose();
});

test("a subscriber that removes the consumer as an attempt begins stops the handler from running", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  let handled = 0;

  const consumer = client.interactions.consume(
    () => {
      handled += 1;
    },
    { ready: false },
  );

  client.interactions.subscribe(() => {
    if (client.interactions.get()[0]?.state === "handling") {
      consumer.dispose();
    }
  });
  await client.start();
  mock.interaction(press());
  consumer.update({ ready: true });
  await flushMicrotasks();

  expect(handled).toBe(0);
  expect(client.interactions.get()).toMatchObject([
    { state: "uncertain", reason: "OUTCOME_UNKNOWN" },
  ]);
  client.dispose();
});

test("a registration handle that was replaced can no longer touch the newer consumer", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const held = createDeferred<void>();
  const handled: string[] = [];

  const first = client.interactions.consume(
    () => {
      handled.push("first");
    },
    { ready: true },
  );

  first.dispose();

  const second = client.interactions.consume(
    async () => {
      handled.push("second");
      await held.promise;
    },
    { ready: true },
  );

  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(client.interactions.get()[0]?.state).toBe("handling");

  first.update({ ready: false, scope: "stale" });
  first.dispose();

  expect(client.interactions.get()[0]?.state).toBe("handling");

  held.resolve();
  await flushMicrotasks();

  expect(handled).toEqual(["second"]);
  expect(client.interactions.get()).toEqual([]);
  second.dispose();
  client.dispose();
});

test("a context update that changes nothing leaves the running attempt alone", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const held = createDeferred<void>();
  const signals: AbortSignal[] = [];

  const registration = client.interactions.consume(
    async (_interaction, context) => {
      signals.push(context.signal);
      await held.promise;
    },
    { ready: true, scope: "session" },
  );

  await client.start();
  mock.interaction(press());
  await flushMicrotasks();
  registration.update({ ready: true, scope: "session" });

  expect(signals[0]?.aborted).toBe(false);
  expect(client.interactions.get()[0]?.state).toBe("handling");
  held.resolve();
  await flushMicrotasks();

  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});
