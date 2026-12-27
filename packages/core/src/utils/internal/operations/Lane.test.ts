import type { NativeResult } from "src/types/NativeResult";
import { createRejectable, flushMicrotasks } from "src/utils/Chime.fixture";
import { ChimeError } from "src/utils/ChimeError";
import { createDeferred } from "src/utils/common/createDeferred";
import { Lane } from "src/utils/internal/operations/Lane";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => vi.useRealTimers());

const accepted: NativeResult<string> = { status: "accepted", value: "done" };

const create = (now = () => 0) => {
  const lifetime = new AbortController();
  const onIdle = vi.fn<() => void>();
  const lane = new Lane({ now, signal: lifetime.signal, onIdle });
  const onLate = vi.fn<(late: NativeResult<string>) => void>();

  const onUnknown = vi.fn<(settle: () => void) => void>();

  const run = (
    call: () => NativeResult<string> | Promise<NativeResult<string>>,
    options: { timeout?: number; signal?: AbortSignal } = {},
    guard: () => ChimeError | null = () => null,
    gate?: () => Promise<ChimeError | null>,
    startup: Promise<ChimeError | null> | null = null,
  ) =>
    lane.run({
      operation: "test.run",
      options: { timeout: 10, ...options },
      guard,
      ...(gate === undefined ? {} : { gate }),
      startup: () => startup,
      call,
      onLate,
      onUnknown,
    });

  return { lane, run, onIdle, onLate, onUnknown, lifetime };
};

test("calls run one after another in the order they were made", async () => {
  const { run } = create();
  const first = createDeferred<NativeResult<string>>();
  const log: string[] = [];

  const one = run(() => {
    log.push("one");

    return first.promise;
  });

  const two = run(() => {
    log.push("two");

    return accepted;
  });

  await flushMicrotasks();

  expect(log).toEqual(["one"]);
  first.resolve(accepted);

  expect(await one).toEqual(accepted);
  expect(await two).toEqual(accepted);
  expect(log).toEqual(["one", "two"]);
});

test("a caller cancelled while queued is refused at once and never starts", async () => {
  const { run } = create();
  const held = createDeferred<NativeResult<string>>();
  const waiting = new AbortController();
  const start = vi.fn(() => accepted);
  const slow = run(() => held.promise);
  const queued = run(start, { signal: waiting.signal });

  waiting.abort();

  expect(await queued).toMatchObject({
    status: "refused",
    error: { code: "CANCELLED", operation: "test.run", outcome: "not-started" },
  });
  held.resolve(accepted);
  await slow;
  await flushMicrotasks();

  expect(start).not.toHaveBeenCalled();
});

test("a guard that fails when the turn comes refuses without starting", async () => {
  const { run } = create();
  const start = vi.fn(() => accepted);

  const failure = new ChimeError({
    code: "RUNTIME_NOT_STARTED",
    operation: "x",
  });

  expect(await run(start, {}, () => failure)).toEqual({
    status: "refused",
    error: failure,
  });
  expect(start).not.toHaveBeenCalled();
});

test("a gate that refuses ends the turn without starting, and the next call still runs", async () => {
  const { run } = create();
  const start = vi.fn(() => accepted);

  const refusal = new ChimeError({
    code: "PERMISSION_REQUIRED",
    operation: "x",
  });

  expect(
    await run(
      start,
      {},
      () => null,
      () => Promise.resolve(refusal),
    ),
  ).toEqual({
    status: "refused",
    error: refusal,
  });
  expect(start).not.toHaveBeenCalled();
  expect(
    await run(
      start,
      {},
      () => null,
      () => Promise.resolve(null),
    ),
  ).toEqual(accepted);
  expect(start).toHaveBeenCalledOnce();
});

test("a gate that outlasts the deadline refuses as not started, and the lane is free afterwards", async () => {
  vi.useFakeTimers();

  const { run, onIdle } = create(() => Date.now());
  const start = vi.fn(() => accepted);

  const stuck = run(
    start,
    { timeout: 50 },
    () => null,
    () => new Promise(() => {}),
  );

  await vi.advanceTimersByTimeAsync(50);

  expect(await stuck).toMatchObject({
    status: "refused",
    error: { code: "TIMEOUT", operation: "test.run", outcome: "not-started" },
  });
  expect(start).not.toHaveBeenCalled();
  expect(onIdle).toHaveBeenCalled();
  expect(await run(start)).toEqual(accepted);
});

test("a caller cancelled while the gate waits is refused without starting", async () => {
  const { run } = create();
  const waiting = new AbortController();
  const start = vi.fn(() => accepted);

  const gated = run(
    start,
    { signal: waiting.signal },
    () => null,
    () => new Promise(() => {}),
  );

  await flushMicrotasks();
  waiting.abort();

  expect(await gated).toMatchObject({
    status: "refused",
    error: { code: "CANCELLED", outcome: "not-started" },
  });
  expect(start).not.toHaveBeenCalled();
});

test("a deadline that passed while queued refuses without starting", async () => {
  let time = 1_000;

  const { run } = create(() => time);
  const held = createDeferred<NativeResult<string>>();
  const start = vi.fn(() => accepted);
  const slow = run(() => held.promise, { timeout: 100 });
  const late = run(start, { timeout: 5 });

  time += 10;
  held.resolve(accepted);
  await slow;

  expect(await late).toMatchObject({
    status: "refused",
    error: { code: "TIMEOUT", outcome: "not-started" },
  });
  expect(start).not.toHaveBeenCalled();
});

test("an unknown call blocks later calls until a late answer settles it", async () => {
  vi.useFakeTimers();

  const { run, onIdle, onLate } = create();
  const held = createDeferred<NativeResult<string>>();
  const unknown = run(() => held.promise, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect(await unknown).toMatchObject({
    status: "unknown",
    error: { code: "TIMEOUT", outcome: "unknown" },
  });

  const start = vi.fn(() => accepted);

  expect(await run(start)).toEqual({ status: "blocked" });
  expect(onIdle).not.toHaveBeenCalled();
  held.resolve(accepted);
  await flushMicrotasks();

  expect(onLate).toHaveBeenCalledWith(accepted);
  expect(onIdle).toHaveBeenCalledOnce();
  expect(await run(start)).toEqual(accepted);
});

test("a late rejection frees the lane without hiding that it was a rejection", async () => {
  vi.useFakeTimers();

  const { run, onLate } = create();
  const late = createRejectable<NativeResult<string>>();
  const first = run(() => late.promise, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await first;
  late.reject(new Error("secret token"));
  await flushMicrotasks();

  expect(onLate.mock.calls[0]?.[0]).toMatchObject({
    status: "rejected",
    error: { code: "NATIVE_REJECTION" },
  });
  expect(await run(() => accepted)).toEqual(accepted);
});

test("an unknown call hands its owner a way to settle it before the SDK answers", async () => {
  vi.useFakeTimers();

  const { run, onIdle, onLate, onUnknown } = create();
  const held = createDeferred<NativeResult<string>>();
  const unknown = run(() => held.promise, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await unknown;

  expect(onUnknown).toHaveBeenCalledOnce();
  expect(onIdle).not.toHaveBeenCalled();
  onUnknown.mock.calls[0]?.[0]?.();

  expect(onLate).not.toHaveBeenCalled();
  expect(onIdle).toHaveBeenCalledOnce();
  expect(await run(() => accepted)).toEqual(accepted);
});

test("a call settled early ignores the SDK's own late answer, and a second unknown call is not unlocked by it", async () => {
  vi.useFakeTimers();

  const { run, onLate, onUnknown } = create();
  const first = createDeferred<NativeResult<string>>();
  const second = createDeferred<NativeResult<string>>();
  const one = run(() => first.promise, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await one;
  onUnknown.mock.calls[0]?.[0]?.();

  const two = run(() => second.promise, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await two;
  first.resolve(accepted);
  await flushMicrotasks();

  expect(onLate).not.toHaveBeenCalled();
  expect(await run(() => accepted)).toEqual({ status: "blocked" });
  onUnknown.mock.calls[0]?.[0]?.();

  expect(await run(() => accepted)).toEqual({ status: "blocked" });
  second.resolve(accepted);
  await flushMicrotasks();

  expect(onLate.mock.calls).toEqual([[accepted]]);
});

test("settling an unknown call early after its late answer, or after disposal, changes nothing", async () => {
  vi.useFakeTimers();

  const { run, lifetime, onLate, onIdle, onUnknown } = create();
  const held = createDeferred<NativeResult<string>>();
  const first = run(() => held.promise, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await first;
  held.resolve(accepted);
  await flushMicrotasks();
  onUnknown.mock.calls[0]?.[0]?.();

  expect(onLate).toHaveBeenCalledOnce();
  expect(onIdle).toHaveBeenCalledOnce();

  const second = run(() => new Promise<NativeResult<string>>(() => undefined), {
    timeout: 10,
  });

  await vi.advanceTimersByTimeAsync(10);
  await second;
  lifetime.abort();
  onUnknown.mock.calls[1]?.[0]?.();

  expect(onIdle).toHaveBeenCalledOnce();
});

test("a rejected call is a failure that does not block the next one", async () => {
  const { run, onIdle } = create();
  const own = new ChimeError({ code: "INVALID_PAYLOAD", operation: "own" });

  expect(await run(() => Promise.reject(own))).toEqual({
    status: "rejected",
    error: own,
  });
  expect(
    await run(() => {
      throw new Error("secret token");
    }),
  ).toMatchObject({
    status: "rejected",
    error: {
      code: "NATIVE_REJECTION",
      operation: "test.run",
      outcome: "unknown",
    },
  });
  expect(await run(() => accepted)).toEqual(accepted);
  await flushMicrotasks();

  expect(onIdle).toHaveBeenCalled();
});

test("a late answer after disposal changes nothing", async () => {
  vi.useFakeTimers();

  const { run, lifetime, onLate, onIdle } = create();
  const held = createDeferred<NativeResult<string>>();
  const first = run(() => held.promise, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await first;
  lifetime.abort();
  held.resolve(accepted);
  await flushMicrotasks();

  expect(onLate).not.toHaveBeenCalled();
  expect(onIdle).not.toHaveBeenCalled();
});

test("a call made before any startup waits at its turn for a startup that began meanwhile, and runs or is refused with its answer", async () => {
  const { lane, onLate } = create();
  const log: string[] = [];

  const queue = (startup: () => Promise<ChimeError | null> | null) =>
    lane.run({
      operation: "test.run",
      options: { timeout: 10 },
      guard: () => null,
      startup,
      call: () => {
        log.push("started");

        return accepted;
      },
      onLate,
    });

  let current: Promise<ChimeError | null> | null = null;
  const succeeds = createDeferred<ChimeError | null>();
  const first = queue(() => current);

  current = succeeds.promise;
  await flushMicrotasks();

  expect(log).toEqual([]);
  succeeds.resolve(null);

  expect(await first).toEqual(accepted);

  const failure = new ChimeError({
    code: "NATIVE_REJECTION",
    operation: "start",
  });

  const fails = createDeferred<ChimeError | null>();

  current = null;

  const second = queue(() => current);

  current = fails.promise;
  fails.resolve(failure);

  expect(await second).toEqual({ status: "refused", error: failure });
  expect(log).toEqual(["started"]);
});

test("a call waits for the startup it was made during, and runs when it succeeded", async () => {
  const { run } = create();
  const startup = createDeferred<ChimeError | null>();
  const start = vi.fn(() => accepted);
  const guard = vi.fn(() => null);
  const outcome = run(start, {}, guard, undefined, startup.promise);

  await flushMicrotasks();

  expect(start).not.toHaveBeenCalled();
  expect(guard).not.toHaveBeenCalled();

  startup.resolve(null);

  expect(await outcome).toEqual(accepted);
  expect(start).toHaveBeenCalledOnce();
});

test("a call whose startup failed is refused with that error, before its guard is asked", async () => {
  const { run } = create();
  const start = vi.fn(() => accepted);
  const guard = vi.fn(() => null);

  const failure = new ChimeError({
    code: "NATIVE_REJECTION",
    operation: "start",
  });

  expect(
    await run(start, {}, guard, undefined, Promise.resolve(failure)),
  ).toEqual({ status: "refused", error: failure });
  expect(guard).not.toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
});

test("a call waiting for startup is bound by its own deadline and its own signal", async () => {
  vi.useFakeTimers();

  const start = vi.fn(() => accepted);
  const never = new Promise<ChimeError | null>(() => {});
  const controller = new AbortController();
  const late = create().run(start, {}, () => null, undefined, never);

  const cancelled = create().run(
    start,
    { timeout: 1000, signal: controller.signal },
    () => null,
    undefined,
    never,
  );

  await flushMicrotasks();
  controller.abort();
  await vi.advanceTimersByTimeAsync(10);

  expect(await late).toMatchObject({
    status: "refused",
    error: { code: "TIMEOUT", operation: "test.run", outcome: "not-started" },
  });
  expect(await cancelled).toMatchObject({
    status: "refused",
    error: { code: "CANCELLED", outcome: "not-started" },
  });
  expect(start).not.toHaveBeenCalled();
});

const QUICK = 40;

test("a caller that aborts before the SDK is called never reaches it, at whichever moment", async () => {
  for (let moment = 0; moment < QUICK; moment += 1) {
    const controller = new AbortController();
    const { run } = create();
    let calls = 0;
    let isLate = false;

    const pending = run(
      () => {
        calls += 1;
        isLate = controller.signal.aborted;

        return accepted;
      },
      { signal: controller.signal },
      undefined,
      () => Promise.resolve(null),
    );

    for (let step = 0; step < moment; step += 1) {
      await Promise.resolve();
    }

    controller.abort();

    const outcome = await pending;

    expect(isLate, `aborted after ${moment} microtasks`).toBe(false);
    // Nobody may hear that nothing was started when the SDK has the call.
    expect(outcome.status === "refused").toBe(calls === 0);

    if (outcome.status === "refused") {
      expect(outcome.error).toMatchObject({
        code: "CANCELLED",
        outcome: "not-started",
      });
    }
  }
});

test("a caller that aborts while the SDK takes the call hears that the outcome is unknown", async () => {
  const controller = new AbortController();
  const { run } = create();

  const outcome = await run(
    () => {
      controller.abort();

      return accepted;
    },
    { signal: controller.signal },
  );

  expect(outcome).toMatchObject({
    status: "unknown",
    error: { code: "CANCELLED", outcome: "unknown" },
  });
});

test("a lane that ends before the SDK is called never reaches it, at whichever moment", async () => {
  for (let moment = 0; moment < QUICK; moment += 1) {
    const { run, lifetime } = create();
    let calls = 0;
    let isLate = false;

    const pending = run(
      () => {
        calls += 1;
        isLate = lifetime.signal.aborted;

        return accepted;
      },
      {},
      undefined,
      () => Promise.resolve(null),
    );

    for (let step = 0; step < moment; step += 1) {
      await Promise.resolve();
    }

    lifetime.abort();

    const outcome = await pending;

    expect(isLate, `ended after ${moment} microtasks`).toBe(false);
    // Nobody may hear that nothing was started when the SDK has the call.
    expect(outcome.status === "refused").toBe(calls === 0);

    if (outcome.status === "refused") {
      expect(outcome.error).toMatchObject({
        code: "DISPOSED",
        outcome: "not-started",
      });
    }
  }
});

test("a clock that is set back does not make a call wait longer than its timeout", async () => {
  vi.useFakeTimers();

  let time = 3_600_000;
  const { run } = create(() => time);

  const settled = vi.fn();

  run(() => new Promise(() => {}), { timeout: 1_000 }).then(settled, settled);
  time = 0;
  await vi.advanceTimersByTimeAsync(1_000);

  expect(settled.mock.calls).toMatchObject([
    [{ status: "unknown", error: { code: "TIMEOUT", outcome: "unknown" } }],
  ]);
});

test("a clock that is set back does not make the gate wait longer than the timeout", async () => {
  vi.useFakeTimers();

  let time = 3_600_000;
  const { run } = create(() => time);
  const call = vi.fn(() => accepted);
  const settled = vi.fn();

  run(call, { timeout: 1_000 }, undefined, () => new Promise(() => {})).then(
    settled,
    settled,
  );
  time = 0;
  await vi.advanceTimersByTimeAsync(1_000);

  expect(settled.mock.calls).toMatchObject([
    [{ status: "refused", error: { code: "TIMEOUT", outcome: "not-started" } }],
  ]);
  expect(call).not.toHaveBeenCalled();
});

test("a clock that jumps a day ahead ends a call that still waits, and leaves one that the SDK has", async () => {
  let time = 0;
  const { run } = create(() => time);
  const gate = createDeferred<null>();
  const answer = createDeferred<typeof accepted>();
  const call = vi.fn(() => accepted);
  const waiting = run(call, {}, undefined, () => gate.promise);
  const sent = create(() => time).run(() => answer.promise);

  await flushMicrotasks();
  time = 86_400_000;
  gate.resolve(null);
  answer.resolve(accepted);

  expect(await waiting).toMatchObject({
    status: "refused",
    error: { code: "TIMEOUT", outcome: "not-started" },
  });
  expect(call).not.toHaveBeenCalled();
  expect(await sent).toMatchObject({ status: "accepted" });
});
