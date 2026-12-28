import type { BadgeResult } from "src/types/BadgeResult";
import type { NativePorts } from "src/types/NativePorts";
import type { NativeResult } from "src/types/NativeResult";
import { Chime } from "src/utils/Chime";
import { createRejectable, flushMicrotasks } from "src/utils/Chime.fixture";
import { ChimeError } from "src/utils/ChimeError";
import { createDeferred } from "src/utils/common/createDeferred";
import { MAX_TIMER_DELAY } from "src/utils/constants/limits";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = { message: z.string() };

const accepted: NativeResult<undefined> = {
  status: "accepted",
  value: undefined,
};

afterEach(() => vi.useRealTimers());

const start = async (
  badge: NonNullable<NativePorts["badge"]>,
  now?: () => number,
) => {
  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "badge",
      operations: ["badge.read", "badge.set"],
      resources: [],
      actions: { foreground: true, background: false, text: false },
    },
    acquire: () => ({ ports: { badge }, ready: Promise.resolve() }),
  });

  const client = new Chime({
    adapter,
    schema,
    ...(now === undefined ? {} : { now }),
  });

  await client.start();

  return client;
};

test("a failed read marks the snapshot as an error and leaks no native text", async () => {
  const client = await start({
    read: () => Promise.reject(new Error("secret token")),
    set: () => Promise.resolve(accepted),
  });

  const result = await client.badge.refresh();

  expect(result).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "badge.read" },
  });
  expect(JSON.stringify(result)).not.toContain("secret");
  expect(JSON.stringify(client.badge.get())).not.toContain("secret");
  expect(client.badge.get()).toMatchObject({
    status: "error",
    value: null,
    checked: null,
    refreshing: false,
    error: { code: "NATIVE_REJECTION", operation: "badge.read" },
  });
  client.dispose();
});

test("a rejected write fails with the adapter's error and the next write may proceed", async () => {
  const rejection = new ChimeError({
    code: "INVALID_PAYLOAD",
    operation: "badge.set",
  });

  const set = vi
    .fn<NonNullable<NativePorts["badge"]>["set"]>()
    .mockResolvedValueOnce({ status: "rejected", error: rejection })
    .mockResolvedValue(accepted);

  const client = await start({ read: () => Promise.resolve(0), set });

  expect(await client.badge.set(3)).toEqual({
    status: "failed",
    error: rejection,
  });
  expect(client.badge.get().value).toBeNull();
  expect(await client.badge.set(4)).toEqual({ status: "ready", value: 4 });
  expect(client.badge.get()).toMatchObject({ status: "ready", value: 4 });
  client.dispose();
});

test("a late rejection of an unknown write clears the doubt without committing it", async () => {
  vi.useFakeTimers();

  const held = createDeferred<NativeResult<undefined>>();
  const set = vi.fn(() => held.promise);
  const client = await start({ read: () => Promise.resolve(2), set });

  await client.badge.refresh();

  const first = client.badge.set(5, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect(await first).toMatchObject({ status: "unknown" });
  expect(client.badge.get()).toMatchObject({
    status: "error",
    error: { code: "OUTCOME_UNKNOWN" },
  });

  held.resolve({
    status: "rejected",
    error: new ChimeError({ code: "NATIVE_REJECTION", operation: "badge.set" }),
  });
  await flushMicrotasks();

  expect(client.badge.get()).toMatchObject({
    status: "ready",
    value: 2,
    error: null,
  });

  set.mockResolvedValue(accepted);

  expect(await client.badge.set(6)).toEqual({ status: "ready", value: 6 });
  client.dispose();
});

test("a write that waits behind a slow one fails when its own deadline passes", async () => {
  vi.useFakeTimers();

  const held = createDeferred<NativeResult<undefined>>();
  const set = vi.fn(() => held.promise);
  const client = await start({ read: () => Promise.resolve(0), set });

  const slow = client.badge.set(1);
  const queued = client.badge.set(2, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect(await queued).toMatchObject({
    status: "failed",
    error: { code: "TIMEOUT", operation: "badge.set", outcome: "not-started" },
  });
  expect(set).toHaveBeenCalledOnce();

  held.resolve(accepted);

  expect(await slow).toEqual({ status: "ready", value: 1 });
  client.dispose();
});

test("a write cancelled while it waits, or before it starts, never reaches the native side", async () => {
  const held = createDeferred<NativeResult<undefined>>();
  const set = vi.fn(() => held.promise);
  const client = await start({ read: () => Promise.resolve(0), set });
  const waiting = new AbortController();
  const slow = client.badge.set(1);
  const queued = client.badge.set(2, { signal: waiting.signal });

  waiting.abort();

  expect(await queued).toMatchObject({
    status: "failed",
    error: { code: "CANCELLED", operation: "badge.set" },
  });

  const early = new AbortController();

  early.abort();

  expect(await client.badge.set(3, { signal: early.signal })).toMatchObject({
    status: "failed",
    error: { code: "CANCELLED" },
  });
  held.resolve(accepted);
  await slow;

  expect(set).toHaveBeenCalledOnce();
  client.dispose();
});

test("badge changes are announced to subscribers and stop at disposal", async () => {
  const client = await start({
    read: () => Promise.resolve(1),
    set: () => Promise.resolve(accepted),
  });

  const seen: [string, number | null, boolean][] = [];

  client.badge.subscribe(() => {
    const { status, value, refreshing } = client.badge.get();

    seen.push([status, value, refreshing]);
  });
  await client.badge.refresh();
  await client.badge.set(8);
  client.dispose();

  expect(await client.badge.set(9)).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(seen).toEqual([
    ["uninitialized", null, true],
    ["ready", 1, false],
    ["ready", 8, false],
  ]);
});

test("a rejected write is a redacted definitive failure and does not block the next write", async () => {
  const set = vi
    .fn<NonNullable<NativePorts["badge"]>["set"]>()
    .mockRejectedValueOnce(new Error("secret token"))
    .mockResolvedValue(accepted);

  const client = await start({ read: () => Promise.resolve(0), set });
  const failed = await client.badge.set(3);

  expect(failed).toMatchObject({
    status: "failed",
    error: {
      code: "NATIVE_REJECTION",
      operation: "badge.set",
      outcome: "unknown",
    },
  });
  expect(JSON.stringify(failed)).not.toContain("secret");
  expect(client.badge.get().value).toBeNull();
  expect(await client.badge.set(4)).toEqual({ status: "ready", value: 4 });
  client.dispose();
});

test("a write that times out blocks conflicting writes until its late promise rejects", async () => {
  vi.useFakeTimers();

  const late = createRejectable<NativeResult<undefined>>();
  const set = vi.fn(() => late.promise);
  const client = await start({ read: () => Promise.resolve(2), set });

  await client.badge.refresh();

  const first = client.badge.set(5, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect(await first).toMatchObject({ status: "unknown" });
  expect(await client.badge.set(6)).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN", outcome: "not-started" },
  });
  expect(set).toHaveBeenCalledTimes(1);
  late.reject(new Error("secret token"));
  await flushMicrotasks();

  expect(client.badge.get()).toMatchObject({ status: "ready", value: 2 });

  set.mockResolvedValue(accepted);

  expect(await client.badge.set(7)).toEqual({ status: "ready", value: 7 });
  client.dispose();
});

test("a badge write timeout past the longest timer waits the longest a timer can", async () => {
  vi.useFakeTimers();

  const timeouts = [Number.POSITIVE_INFINITY, MAX_TIMER_DELAY + 1];

  for (const timeout of timeouts) {
    const held = createDeferred<NativeResult<undefined>>();

    const client = await start(
      { read: () => Promise.resolve(0), set: () => held.promise },
      () => 1_000,
    );

    const settled = vi.fn<(result: BadgeResult) => void>();
    const write = client.badge.set(3, { timeout }).then(settled);

    await vi.advanceTimersByTimeAsync(MAX_TIMER_DELAY - 1);

    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await write;

    expect(settled.mock.calls[0]?.[0]).toMatchObject({
      status: "unknown",
      error: { code: "TIMEOUT" },
    });
    client.dispose();
  }
});

const createWorld = () => {
  const world = {
    badge: 0,
    reads: 0,
    set: (count: number): Promise<NativeResult<undefined>> => {
      world.badge = count;

      return Promise.resolve(accepted);
    },
    read: (): Promise<number> => Promise.resolve(world.badge),
    port: {
      read: () => {
        world.reads += 1;

        return world.read();
      },
      set: (count: number) => world.set(count),
    },
  };

  return world;
};

test("a snapshot carries when the count was read, so a change the OS made since shows as old", async () => {
  const world = createWorld();
  let now = 1_000;
  const client = await start(world.port, () => now);

  expect(client.badge.get()).toEqual({
    status: "uninitialized",
    value: null,
    checked: null,
    refreshing: false,
    error: null,
  });
  world.badge = 3;
  await client.badge.refresh();
  expect(client.badge.get()).toEqual({
    status: "ready",
    value: 3,
    checked: { at: 1_000 },
    refreshing: false,
    error: null,
  });

  world.badge = 7;
  now = 61_000;

  expect(client.badge.get()).toMatchObject({
    value: 3,
    checked: { at: 1_000 },
  });
  await client.badge.refresh();

  expect(client.badge.get()).toMatchObject({
    value: 7,
    checked: { at: 61_000 },
  });
  client.dispose();
});

test("an adapter with no badge operation reads unsupported", () => {
  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "plain",
      operations: [],
      resources: [],
      actions: { foreground: true, background: false, text: false },
    },
    acquire: () => ({ ports: {}, ready: Promise.resolve() }),
  });

  const client = new Chime({ adapter, schema });

  expect(client.badge.get()).toMatchObject({
    status: "unsupported",
    value: null,
    checked: null,
  });
  client.dispose();
});

test("refreshing is true while a read is in flight and the count stays until it answers", async () => {
  const world = createWorld();
  const slow = createDeferred<number>();
  const client = await start(world.port, () => 5);

  world.badge = 2;
  await client.badge.refresh();
  world.read = () => slow.promise;

  const pending = client.badge.refresh();

  await flushMicrotasks();
  expect(client.badge.get()).toMatchObject({
    status: "ready",
    value: 2,
    refreshing: true,
  });
  slow.resolve(4);
  await pending;

  expect(client.badge.get()).toMatchObject({
    status: "ready",
    value: 4,
    refreshing: false,
  });
  client.dispose();
});

test("a failed refresh marks the snapshot as an error and keeps the last count", async () => {
  const world = createWorld();
  const client = await start(world.port, () => 1_000);

  world.badge = 3;
  await client.badge.refresh();
  world.badge = 9;
  world.read = () => Promise.reject(new Error("native"));

  expect(await client.badge.refresh()).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION" },
  });
  expect(client.badge.get()).toMatchObject({
    status: "error",
    value: 3,
    checked: { at: 1_000 },
    refreshing: false,
    error: { code: "NATIVE_REJECTION", operation: "badge.read" },
  });

  world.read = () => Promise.resolve(world.badge);

  expect(await client.badge.refresh()).toEqual({ status: "ready", value: 9 });
  expect(client.badge.get()).toMatchObject({
    status: "ready",
    value: 9,
    error: null,
  });
  client.dispose();
});

test("a read that cannot start leaves the snapshot alone", async () => {
  const client = await start(
    { read: () => Promise.resolve(1), set: () => Promise.resolve(accepted) },
    () => 1_000,
  );

  await client.badge.refresh();
  client.dispose();

  expect((await client.badge.refresh()).status).toBe("failed");
  expect(client.badge.get()).toMatchObject({ status: "ready", value: 1 });
});

test("a write that timed out marks the count as unknown until the SDK answers late", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const hang = createDeferred<NativeResult<undefined>>();
  const client = await start(world.port, () => 1_000);

  world.badge = 3;
  await client.badge.refresh();

  world.set = (count) => {
    world.badge = count;

    return hang.promise;
  };

  const pending = client.badge.set(5, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect(await pending).toMatchObject({ status: "unknown" });
  expect(client.badge.get()).toMatchObject({
    status: "error",
    value: 3,
    checked: { at: 1_000 },
    error: {
      code: "OUTCOME_UNKNOWN",
      operation: "badge.set",
      outcome: "unknown",
    },
  });

  hang.resolve(accepted);
  await flushMicrotasks();

  expect(client.badge.get()).toMatchObject({
    status: "ready",
    value: 5,
    error: null,
  });
  client.dispose();
});

test("a write that timed out before any read marks the snapshot as an error with no count", async () => {
  vi.useFakeTimers();

  const client = await start(
    { read: () => Promise.resolve(0), set: () => new Promise(() => undefined) },
    () => 1_000,
  );

  const pending = client.badge.set(5, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await pending;

  expect(client.badge.get()).toMatchObject({
    status: "error",
    value: null,
    checked: null,
    error: { code: "OUTCOME_UNKNOWN" },
  });
  client.dispose();
});

test("a read after a write that timed out settles it: the lane opens and the next write reaches the SDK", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const client = await start(world.port, () => 1_000);

  world.set = () => new Promise(() => undefined);

  const first = client.badge.set(5);

  await vi.advanceTimersByTimeAsync(10_000);
  expect((await first).status).toBe("unknown");
  expect(await client.badge.set(6, { timeout: 10 })).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });

  world.set = (count) => {
    world.badge = count;

    return Promise.resolve(accepted);
  };

  world.badge = 5;

  expect(await client.badge.refresh()).toEqual({ status: "ready", value: 5 });
  expect(client.badge.get()).toMatchObject({ status: "ready", value: 5 });
  expect(await client.badge.set(6)).toEqual({ status: "ready", value: 6 });
  expect(world.badge).toBe(6);
  client.dispose();
});

test("a subscriber that reads the count again as soon as a write timed out settles it", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const client = await start(world.port, () => 1_000);

  world.set = () => new Promise(() => undefined);
  client.badge.subscribe(() => {
    const { error, refreshing } = client.badge.get();

    if (error?.code === "OUTCOME_UNKNOWN" && !refreshing) {
      client.badge.refresh().catch(() => undefined);
    }
  });

  const first = client.badge.set(5);

  await vi.advanceTimersByTimeAsync(10_000);

  expect(await first).toMatchObject({ status: "unknown" });
  expect(client.badge.get()).toMatchObject({ status: "ready", error: null });

  world.set = async () => accepted;

  expect(await client.badge.set(6)).toEqual({ status: "ready", value: 6 });
  client.dispose();
});

test("a read that disagrees with a write that timed out settles it as not applied", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const client = await start(world.port, () => 1_000);

  world.badge = 3;
  world.set = () => new Promise(() => undefined);

  const first = client.badge.set(5);

  await vi.advanceTimersByTimeAsync(10_000);
  await first;

  world.set = (count) => {
    world.badge = count;

    return Promise.resolve(accepted);
  };

  expect(await client.badge.refresh()).toEqual({ status: "ready", value: 3 });
  expect(client.badge.get()).toMatchObject({ status: "ready", value: 3 });
  expect(await client.badge.set(6)).toEqual({ status: "ready", value: 6 });
  client.dispose();
});

test("a read that began before the write timed out does not settle it", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const client = await start(world.port, () => 1_000);
  const slow = createDeferred<number>();

  world.set = () => new Promise(() => undefined);

  const write = client.badge.set(5, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(0);
  world.read = () => slow.promise;

  const early = client.badge.refresh();

  await vi.advanceTimersByTimeAsync(10);
  await write;
  slow.resolve(3);
  await early;

  expect(await client.badge.set(6, { timeout: 10 })).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  client.dispose();
});

test("a failed read after a write that timed out leaves the lane locked", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const client = await start(world.port, () => 1_000);

  world.set = () => new Promise(() => undefined);

  const write = client.badge.set(5);

  await vi.advanceTimersByTimeAsync(10_000);
  await write;
  world.read = () => Promise.reject(new Error("native"));
  await client.badge.refresh();

  expect(await client.badge.set(6, { timeout: 10 })).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  client.dispose();
});

test("a late result of a write that a read already settled changes nothing", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const hang = createDeferred<NativeResult<undefined>>();
  const client = await start(world.port, () => 1_000);

  world.set = () => hang.promise;

  const first = client.badge.set(5);

  await vi.advanceTimersByTimeAsync(10_000);
  await first;
  world.badge = 3;
  await client.badge.refresh();
  world.set = () => new Promise(() => undefined);

  const second = client.badge.set(6);

  await vi.advanceTimersByTimeAsync(10_000);
  await second;
  hang.resolve(accepted);
  await flushMicrotasks();

  expect(client.badge.get()).toMatchObject({
    status: "error",
    value: 3,
    error: { code: "OUTCOME_UNKNOWN" },
  });
  expect(await client.badge.set(7, { timeout: 10 })).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  client.dispose();
});

test("a refresh that loses to a write resolves the count the snapshot holds", async () => {
  const world = createWorld();
  const slow = createDeferred<number>();
  const client = await start(world.port, () => 1_000);

  world.badge = 3;
  world.read = () => slow.promise;

  const refresh = client.badge.refresh();

  await flushMicrotasks();
  world.read = () => Promise.resolve(world.badge);
  await client.badge.set(5);
  slow.resolve(3);

  const result = await refresh;

  expect(client.badge.get()).toMatchObject({ status: "ready", value: 5 });
  expect(result).toEqual({ status: "ready", value: 5 });
  client.dispose();
});

test("two overlapping refreshes that settle out of order keep the newer read", async () => {
  const world = createWorld();
  const older = createDeferred<number>();
  const newer = createDeferred<number>();
  const reads = [older, newer];
  const client = await start(world.port, () => 1_000);

  world.read = () => reads.shift()?.promise ?? Promise.resolve(world.badge);

  const first = client.badge.refresh();

  await flushMicrotasks();

  const second = client.badge.refresh();

  await flushMicrotasks();
  newer.resolve(7);
  await second;
  older.resolve(3);

  expect(await first).toEqual({ status: "ready", value: 7 });
  expect(client.badge.get()).toMatchObject({ status: "ready", value: 7 });
  client.dispose();
});

test("an older read that succeeded survives a newer read that failed", async () => {
  const world = createWorld();
  const older = createDeferred<number>();
  const newer = createRejectable<number>();
  const reads = [older, newer];
  const client = await start(world.port, () => 1_000);

  world.read = () => reads.shift()?.promise ?? Promise.resolve(world.badge);

  const first = client.badge.refresh();

  await flushMicrotasks();

  const second = client.badge.refresh();

  await flushMicrotasks();
  older.resolve(3);
  await flushMicrotasks();
  expect(client.badge.get()).toMatchObject({
    status: "uninitialized",
    value: null,
  });
  newer.reject(new Error("native"));

  expect((await second).status).toBe("failed");
  expect(client.badge.get()).toMatchObject({
    status: "error",
    value: 3,
    error: { code: "NATIVE_REJECTION" },
  });
  expect(await first).toEqual({ status: "ready", value: 3 });
  client.dispose();
});

test("a read parked behind a write in flight answers its own count while the snapshot holds none", async () => {
  const world = createWorld();
  const slow = createDeferred<number>();
  const written = createDeferred<NativeResult<undefined>>();
  const client = await start(world.port, () => 1_000);

  world.read = () => slow.promise;
  world.set = () => written.promise;

  const refresh = client.badge.refresh();

  await flushMicrotasks();

  const write = client.badge.set(5);

  await flushMicrotasks();
  slow.resolve(2);

  expect(await refresh).toEqual({ status: "ready", value: 2 });
  expect(client.badge.get()).toMatchObject({
    status: "uninitialized",
    value: null,
    refreshing: false,
  });
  written.resolve(accepted);
  await write;

  expect(client.badge.get()).toMatchObject({ status: "ready", value: 5 });
  client.dispose();
});

test("a read that settles while a write that timed out is unresolved answers the error the snapshot holds", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const slow = createDeferred<number>();
  const client = await start(world.port, () => 1_000);

  world.read = () => slow.promise;

  const early = client.badge.refresh();

  await vi.advanceTimersByTimeAsync(0);
  world.set = () => new Promise(() => undefined);

  const write = client.badge.set(5, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await write;
  slow.resolve(3);

  expect(await early).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  client.dispose();
});

test("an older read never overrides an accepted write, even after a newer read fails", async () => {
  const world = createWorld();
  const slow = createDeferred<number>();
  const failing = createRejectable<number>();
  const client = await start(world.port, () => 1_000);

  world.read = () => slow.promise;

  const older = client.badge.refresh();

  await flushMicrotasks();
  await client.badge.set(5);
  world.read = () => failing.promise;

  const newer = client.badge.refresh();

  await flushMicrotasks();
  slow.resolve(3);
  await older;
  failing.reject(new Error("native"));
  await newer;

  expect(client.badge.get()).toMatchObject({
    status: "error",
    value: 5,
    error: { code: "NATIVE_REJECTION" },
  });
  client.dispose();
});

test("an older read never overrides a write the SDK accepted late, even after a newer read fails", async () => {
  vi.useFakeTimers();

  const world = createWorld();
  const slow = createDeferred<number>();
  const hang = createDeferred<NativeResult<undefined>>();
  const failing = createRejectable<number>();
  const client = await start(world.port, () => 1_000);

  world.read = () => slow.promise;

  const older = client.badge.refresh();

  await vi.advanceTimersByTimeAsync(0);
  world.set = () => hang.promise;

  const write = client.badge.set(5, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  await write;
  slow.resolve(3);
  await older;
  hang.resolve(accepted);
  await flushMicrotasks();
  world.read = () => failing.promise;

  const newer = client.badge.refresh();

  await flushMicrotasks();
  failing.reject(new Error("native"));
  await newer;

  expect(client.badge.get()).toMatchObject({ status: "error", value: 5 });
  client.dispose();
});

test("a rejected write releases the older read it held back", async () => {
  const world = createWorld();
  const slow = createDeferred<number>();
  const written = createDeferred<NativeResult<undefined>>();
  const client = await start(world.port, () => 1_000);

  world.read = () => slow.promise;
  world.set = () => written.promise;

  const older = client.badge.refresh();

  await flushMicrotasks();

  const write = client.badge.set(9);

  await flushMicrotasks();
  slow.resolve(2);
  await older;
  expect(client.badge.get()).toMatchObject({ status: "uninitialized" });
  written.resolve({
    status: "rejected",
    error: new ChimeError({ code: "INVALID_PAYLOAD", operation: "badge.set" }),
  });

  expect(await write).toMatchObject({ status: "failed" });
  expect(client.badge.get()).toMatchObject({ status: "ready", value: 2 });
  client.dispose();
});

test("a refresh made in the same tick as a write that is then rejected still lands in the snapshot", async () => {
  const client = await start(
    {
      read: () => Promise.resolve(0),
      set: () => Promise.reject(new Error("secret token")),
    },
    () => 1_000,
  );

  const writing = client.badge.set(0);
  const reading = client.badge.refresh();

  expect(await reading).toEqual({ status: "ready", value: 0 });
  expect(await writing).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION" },
  });
  expect(client.badge.get()).toMatchObject({
    status: "ready",
    value: 0,
    checked: { at: 1_000 },
  });
  client.dispose();
});

test("a subscriber that disposes the Chime as a badge read begins keeps the SDK from being asked", async () => {
  const read = vi.fn(() => Promise.resolve(3));
  const client = await start({ read, set: () => Promise.resolve(accepted) });

  client.badge.subscribe(() => client.dispose());

  expect(await client.badge.refresh()).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(read).not.toHaveBeenCalled();
});
