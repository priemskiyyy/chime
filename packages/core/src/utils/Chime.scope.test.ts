import { createMockAdapter } from "src/mock/createMockAdapter";
import type { HandlingContext } from "src/types/HandlingContext";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

afterEach(() => vi.useRealTimers());

const createStarted = async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });
  const codes: string[] = [];
  const handled: string[] = [];

  chime.diagnostics.on(({ code }) => {
    codes.push(code);
  });
  await chime.start();

  return {
    chime,
    codes,
    handled,
    tap: (id: string) =>
      mock.press({ type: "message", data: { conversation: { id } } }),
    handleAs:
      (person: string) =>
      ({ data }: { data: { conversation: { id: string } } }) => {
        handled.push(`${person}: ${data.conversation.id}`);
      },
  };
};

test("a press that waits for one person is dropped when the next one comes, and that is told", async () => {
  const { chime, codes, handled, tap, handleAs } = await createStarted();

  const consumer = chime.interactions.consume(handleAs("consumer"), {
    ready: false,
    scope: "ann",
  });

  tap("of-ann");
  consumer.update({ ready: true, scope: "bob" });
  await flushMicrotasks();

  expect(handled).toEqual([]);
  expect(chime.interactions.get()).toEqual([]);
  expect(codes).toEqual(["interaction.dropped"]);

  tap("of-bob");
  await flushMicrotasks();

  expect(handled).toEqual(["consumer: of-bob"]);
  chime.dispose();
});

test("a press that comes while somebody hears that an old one expired stays with the person it came for", async () => {
  vi.useFakeTimers();

  const { chime, codes, handled, tap, handleAs } = await createStarted();

  const consumer = chime.interactions.consume(handleAs("consumer"), {
    ready: false,
    scope: "ann",
  });

  chime.diagnostics.on(({ code }) => {
    if (code === "interaction.expired") {
      consumer.update({ ready: true, scope: "bob" });
    }
  });

  tap("old");
  vi.setSystemTime(Date.now() + 86_400_000);
  tap("of-ann");
  await flushMicrotasks();

  expect(handled).toEqual([]);
  expect(chime.interactions.get()).toEqual([]);
  expect(codes).toEqual(["interaction.expired", "interaction.dropped"]);
  chime.dispose();
});

test("a sign-out drops what waited, and the same person who comes back does not get it either", async () => {
  const { chime, codes, handled, tap, handleAs } = await createStarted();

  const consumer = chime.interactions.consume(handleAs("consumer"), {
    ready: false,
    scope: "ann",
  });

  tap("first");
  tap("second");
  consumer.update({ ready: false, scope: null });

  expect(chime.interactions.get()).toEqual([]);
  expect(codes).toEqual(["interaction.dropped", "interaction.dropped"]);

  consumer.update({ ready: true, scope: "ann" });
  await flushMicrotasks();

  expect(handled).toEqual([]);
  chime.dispose();
});

test("a press that came before anybody was known waits for the first person", async () => {
  const { chime, codes, handled, tap, handleAs } = await createStarted();

  tap("without a consumer");

  const consumer = chime.interactions.consume(handleAs("consumer"), {
    ready: false,
  });

  tap("without a person");
  consumer.update({ ready: false, scope: "ann" });

  expect(chime.interactions.get()).toHaveLength(2);

  consumer.update({ ready: true, scope: "ann" });
  await flushMicrotasks();

  expect(handled).toEqual([
    "consumer: without a consumer",
    "consumer: without a person",
  ]);
  expect(codes).toEqual(["interaction.completed", "interaction.completed"]);
  chime.dispose();
});

test("a press that comes after the sign-out waits for the next person", async () => {
  const { chime, codes, handled, tap, handleAs } = await createStarted();

  const consumer = chime.interactions.consume(handleAs("consumer"), {
    ready: false,
    scope: "ann",
  });

  tap("of-ann");
  consumer.update({ ready: false, scope: null });
  tap("of-nobody");
  consumer.update({ ready: true, scope: "bob" });
  await flushMicrotasks();

  expect(handled).toEqual(["consumer: of-nobody"]);
  expect(codes).toEqual(["interaction.dropped", "interaction.completed"]);
  chime.dispose();
});

test("a press that arrives while the session of its person loads is handled when it has loaded", async () => {
  const { chime, codes, handled, tap, handleAs } = await createStarted();

  const consumer = chime.interactions.consume(handleAs("consumer"), {
    ready: false,
    scope: "ann",
  });

  tap("early");
  consumer.update({ ready: true, scope: "ann" });
  await flushMicrotasks();

  expect(handled).toEqual(["consumer: early"]);
  expect(codes).toEqual(["interaction.completed"]);
  chime.dispose();
});

test("a handler that runs when its person leaves is stopped, and nobody can run its press again", async () => {
  const { chime, codes, tap } = await createStarted();
  const signals: AbortSignal[] = [];
  const work = createDeferred<undefined>();

  const consumer = chime.interactions.consume(
    (_interaction: object, { signal }: HandlingContext) => {
      signals.push(signal);

      return work.promise;
    },
    { ready: true, scope: "ann" },
  );

  tap("of-ann");

  const id = chime.interactions.get()[0]?.id ?? "";

  consumer.update({ ready: true, scope: "bob" });

  expect(signals.map(({ aborted }) => aborted)).toEqual([true]);
  expect(codes).toEqual(["interaction.uncertain", "interaction.dropped"]);
  expect(chime.interactions.get()).toEqual([]);
  expect(await chime.interactions.retry(id, { uncertain: true })).toMatchObject(
    { status: "failed", error: { code: "NOT_CURRENT" } },
  );

  work.resolve(undefined);
  await flushMicrotasks();

  expect(signals).toHaveLength(1);
  chime.dispose();
});

test("a press from before anybody was known belongs to the person whose handler began it", async () => {
  const { chime, codes, tap } = await createStarted();

  tap("early");

  const consumer = chime.interactions.consume(
    () => {
      throw new Error("The conversation did not load");
    },
    { ready: true, scope: "ann" },
  );

  await flushMicrotasks();

  expect(chime.interactions.get()).toMatchObject([{ state: "failed" }]);

  consumer.update({ ready: true, scope: "bob" });

  expect(chime.interactions.get()).toEqual([]);
  expect(codes).toEqual(["interaction.failed", "interaction.dropped"]);
  chime.dispose();
});

test("a handler that runs for nobody is stopped when a person comes, and its press stays uncertain", async () => {
  const { chime, codes, handled, tap, handleAs } = await createStarted();

  const first = chime.interactions.consume(() => new Promise(() => {}), {
    ready: true,
  });

  tap("early");
  first.update({ ready: false, scope: "ann" });

  expect(chime.interactions.get()).toMatchObject([{ state: "uncertain" }]);
  expect(codes).toEqual(["interaction.uncertain"]);

  const id = chime.interactions.get()[0]?.id ?? "";

  first.dispose();
  chime.interactions.consume(handleAs("ann"), { ready: true, scope: "ann" });
  await chime.interactions.retry(id, { uncertain: true });
  await flushMicrotasks();

  expect(handled).toEqual(["ann: early"]);
  chime.dispose();
});

test("removing the consumer names nobody, so what waits is kept for the same person and dropped for another", async () => {
  const { chime, codes, handled, tap, handleAs } = await createStarted();

  const waiting = { ready: false, scope: "ann" };

  chime.interactions.consume(handleAs("first"), waiting).dispose();
  tap("while-away");

  const second = chime.interactions.consume(handleAs("second"), {
    ready: true,
    scope: "ann",
  });

  await flushMicrotasks();

  expect(handled).toEqual(["second: while-away"]);

  second.dispose();
  tap("while-away-again");
  chime.interactions.consume(handleAs("bob"), { ready: true, scope: "bob" });
  await flushMicrotasks();

  expect(handled).toEqual(["second: while-away"]);
  expect(chime.interactions.get()).toEqual([]);
  expect(codes).toEqual(["interaction.completed", "interaction.dropped"]);
  chime.dispose();
});

test("whoever watches the queue sees all of them leave at once, before any handler of the next person", async () => {
  const { chime, tap } = await createStarted();
  const seen: string[][] = [];

  const consumer = chime.interactions.consume(() => {}, {
    ready: false,
    scope: "ann",
  });

  tap("one");
  tap("two");
  chime.interactions.subscribe(() => {
    seen.push(chime.interactions.get().map(({ state }) => state));
  });
  consumer.update({ ready: true, scope: "bob" });

  expect(seen).toEqual([[]]);
  chime.dispose();
});

test("a stopped handler that ends the Chime while its person leaves finds an empty queue afterwards", async () => {
  const { chime, tap } = await createStarted();

  const consumer = chime.interactions.consume(
    (_interaction, { signal }) => {
      signal.addEventListener("abort", () => chime.dispose());

      return new Promise(() => {});
    },
    { ready: true, scope: "ann" },
  );

  tap("handled");
  tap("waiting");
  await flushMicrotasks();
  consumer.update({ ready: true, scope: "bob" });

  expect(chime.interactions.get()).toEqual([]);
});
