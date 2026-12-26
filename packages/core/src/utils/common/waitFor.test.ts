import { afterEach, expect, test, vi } from "vitest";

import { waitFor } from "src/utils/common/waitFor";

afterEach(() => vi.useRealTimers());

test("one waiter's abort does not cancel a shared read", async () => {
  const controller = new AbortController();
  const promise = Promise.resolve(42);

  const cancelled = waitFor(
    () => promise,
    { signal: controller.signal },
    "read",
    "not-started",
  );

  const current = waitFor(() => promise, {}, "read", "not-started");

  controller.abort();

  expect((await cancelled).status).toBe("failed");
  expect(await current).toEqual({ status: "completed", value: 42 });
});

test("timeout after native submission preserves unknown certainty", async () => {
  vi.useFakeTimers();

  const result = waitFor(
    () => new Promise<undefined>(() => undefined),
    { timeout: 20 },
    "display",
    "unknown",
  );

  await vi.advanceTimersByTimeAsync(20);

  expect(await result).toMatchObject({
    status: "failed",
    error: { code: "TIMEOUT", outcome: "unknown" },
  });
  expect(vi.getTimerCount()).toBe(0);
});

test("a signal that is already aborted fails at once and leaves no timer behind", async () => {
  vi.useFakeTimers();

  const controller = new AbortController();

  controller.abort();

  const result = await waitFor(
    () => 1,
    { signal: controller.signal },
    "read",
    "not-started",
  );

  expect(result).toMatchObject({
    status: "failed",
    error: { code: "CANCELLED", operation: "read", outcome: "not-started" },
  });
  expect(vi.getTimerCount()).toBe(0);
});

test("a lifetime that ends fails every waiter as disposed, before or during the wait", async () => {
  const ended = new AbortController();

  ended.abort();

  expect(
    await waitFor(() => 1, {}, "read", "not-started", ended.signal),
  ).toMatchObject({ status: "failed", error: { code: "DISPOSED" } });

  const lifetime = new AbortController();
  const pending = new Promise<number>(() => {});

  const waiting = waitFor(
    () => pending,
    {},
    "read",
    "unknown",
    lifetime.signal,
  );

  lifetime.abort();

  expect(await waiting).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED", outcome: "unknown" },
  });
});

test("a rejection that is not a ChimeError becomes a redacted native rejection", async () => {
  const result = await waitFor(
    () => Promise.reject(new Error("secret token abc")),
    {},
    "display",
    "unknown",
  );

  expect(result).toMatchObject({
    status: "failed",
    error: {
      code: "NATIVE_REJECTION",
      operation: "display",
      outcome: "unknown",
    },
  });
  expect(JSON.stringify(result)).not.toContain("secret");
});

test("a thunk that throws becomes a native rejection and the work starts at once", async () => {
  let started = false;

  const pending = waitFor(
    () => {
      started = true;

      throw new Error("secret token");
    },
    {},
    "read",
    "not-started",
  );

  expect(started).toBe(true);
  expect(await pending).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "read" },
  });
});
