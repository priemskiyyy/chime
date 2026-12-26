import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { Chime } from "src/utils/Chime";
import { ChimeError } from "src/utils/ChimeError";
import { createMockAdapter } from "src/mock/createMockAdapter";
import { flushMicrotasks } from "src/utils/Chime.fixture";
import type { NativeResult } from "src/types/NativeResult";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationRef } from "src/types/NotificationRef";
import type { SubmissionResult } from "src/types/SubmissionResult";
import { createDeferred } from "src/utils/common/createDeferred";
import { MAX_TIMER_DELAY } from "src/utils/constants/limits";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { BadgeStore } from "src/utils/internal/operations/BadgeStore";

const schema = { message: z.string() };

const request = {
  id: "logical",
  type: "message",
  data: "hello",
  content: { title: "Hello" },
} satisfies Parameters<Chime<typeof schema, NotificationAdapter>["display"]>[0];

afterEach(() => vi.useRealTimers());

const readBadge: ConstructorParameters<typeof BadgeStore>[0]["read"] = async (
  operation,
  read,
) => {
  const pending = read();

  if (pending === undefined) {
    return {
      status: "failed",
      error: new ChimeError({ code: "UNSUPPORTED_OPERATION", operation }),
    };
  }

  return { status: "ready", value: await pending };
};

test("a badge read started during a write cannot overwrite its accepted value", async () => {
  const read = createDeferred<number>();
  const written = createDeferred<NativeResult<undefined>>();

  const badge = new BadgeStore({
    supported: true,
    read: readBadge,
    guard: () => null,
    started: () => null,
    now: () => 0,
    signal: new AbortController().signal,
    report: () => undefined,
    port: () => ({ read: () => read.promise, set: () => written.promise }),
  });

  const write = badge.set(5);

  await flushMicrotasks();

  const refresh = badge.refresh();

  written.resolve({ status: "accepted", value: undefined });
  await write;
  read.resolve(0);
  await refresh;

  expect(badge.get()).toMatchObject({ status: "ready", value: 5 });
  badge.close();
});

test("local commands preserve scoped identities and expose list, badge and settings results", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    namespace: "app",
    now: () => 1000,
  });

  expect(await client.display(request)).toMatchObject({
    status: "failed",
    error: { code: "RUNTIME_NOT_STARTED" },
  });
  await client.start();

  expect(client.native.status).toBe("available");
  expect(await client.permissions.openSettings()).toEqual({
    status: "submitted",
  });
  expect(await client.display(request)).toMatchObject({
    status: "submitted",
    ref: { namespace: "app", owner: "mock", id: "logical" },
  });
  expect(await client.displayed.list()).toMatchObject({
    status: "ready",
    value: { refs: [{ id: "logical" }], completeness: "complete" },
  });
  await client.schedule({
    ...request,
    trigger: { at: 2000 },
  });

  expect(await client.scheduled.list()).toMatchObject({
    status: "ready",
    value: { refs: [{ id: "logical" }] },
  });
  expect((await client.displayed.dismiss("logical")).status).toBe("submitted");
  expect((await client.scheduled.cancel("logical")).status).toBe("submitted");
  expect(await client.displayed.list()).toMatchObject({ value: { refs: [] } });
  expect(await client.scheduled.list()).toMatchObject({ value: { refs: [] } });
  expect(await client.badge.refresh()).toEqual({ status: "ready", value: 0 });
  expect(await client.badge.set(3)).toEqual({ status: "ready", value: 3 });
  expect(client.badge.get()).toMatchObject({ status: "ready", value: 3 });
  client.dispose();

  expect((await client.badge.refresh()).status).toBe("failed");
  expect((await client.displayed.list()).status).toBe("failed");
});

test("placement reaches the adapter as a copy the caller cannot change afterwards", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const channel = { id: "alerts" };
  const group = { id: "inbox" };
  const thread = { id: "conversation" };

  await client.start();
  await client.display({
    ...request,
    android: { channel, group },
    ios: { thread },
  });
  channel.id = "changed";
  group.id = "changed";
  thread.id = "changed";

  expect(mock.submissions[0]).toMatchObject({
    android: { channel: { id: "alerts" }, group: { id: "inbox" } },
    ios: { thread: { id: "conversation" } },
  });
  client.dispose();
});

test("expiry and audience travel in the envelope the adapter receives", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await client.display({
    ...request,
    expires: { at: 9_000_000_000_000 },
    audience: { user: { id: "ada" } },
  });

  expect(JSON.parse(mock.submissions[0]?.envelope ?? "null")).toMatchObject({
    expires: { at: 9_000_000_000_000 },
    audience: { user: { id: "ada" } },
  });
  client.dispose();
});

test("invalid commands fail before entering the native adapter", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => 1000 });

  await client.start();

  for (const input of [
    { ...request, id: "" },
    { ...request, id: "x".repeat(257) },
  ]) {
    expect(await client.display(input)).toMatchObject({
      status: "failed",
      error: { code: "INVALID_PAYLOAD" },
    });
  }

  for (const at of [
    999,
    1_000,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ]) {
    expect(
      await client.schedule({
        ...request,
        trigger: { at },
      }),
    ).toMatchObject({ status: "failed", error: { code: "INVALID_TRIGGER" } });
  }

  expect(
    await client.scheduled.cancel({
      id: "foreign",
      native: { id: "foreign" },
      namespace: "other",
      owner: "mock",
    }),
  ).toMatchObject({ status: "failed", error: { code: "OWNERSHIP_MISMATCH" } });
  expect(await client.badge.set(-1)).toMatchObject({
    status: "failed",
    error: { code: "INVALID_PAYLOAD" },
  });
  expect(mock.submissions).toEqual([]);
  mock.controls.display = async () => ({
    status: "rejected",
    error: new ChimeError({ code: "INVALID_PAYLOAD", operation: "display" }),
  });

  expect(await client.display(request)).toMatchObject({
    status: "failed",
    error: { code: "INVALID_PAYLOAD" },
  });
  client.dispose();
});

test("absent ports remain explicitly unsupported instead of successful stubs", async () => {
  const mock = createMockAdapter();

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      ...mock.adapter.descriptor,
      operations: [],
      resources: [],
    },
    acquire: () => ({ ports: {}, ready: Promise.resolve(undefined) }),
  });

  const client = new Chime({ adapter, schema });

  expect(client.permissions.get().status).toBe("unsupported");
  expect(client.push.get().status).toBe("unsupported");
  expect(await client.registerBackgroundHandler(() => undefined)).toMatchObject(
    { status: "failed", error: { code: "UNSUPPORTED_OPERATION" } },
  );
  await client.start();

  expect(await client.permissions.request()).toMatchObject({
    status: "unsupported",
  });
  expect(await client.push.register()).toMatchObject({ status: "unsupported" });
  expect(await client.badge.refresh()).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(await client.badge.set(1)).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(await client.display(request)).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(await client.scheduled.cancel("one")).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(await client.displayed.list()).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(
    await client.schedule({
      ...request,
      trigger: {
        at: Date.now() + 10_000,
      },
    }),
  ).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(client.operations).toEqual([]);
  client.dispose();
});

test("an unknown badge write blocks conflicting writes until positive reconciliation", async () => {
  vi.useFakeTimers();

  const held = createDeferred<NativeResult<undefined>>();
  const set = vi.fn(() => held.promise);
  const lifetime = new AbortController();

  const store = new BadgeStore({
    supported: true,
    read: readBadge,
    port: () => ({ read: async () => 0, set }),
    guard: () => null,
    started: () => null,
    now: () => 0,
    signal: lifetime.signal,
    report: () => undefined,
  });

  const first = store.set(5, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect(await first).toMatchObject({
    status: "unknown",
    error: { outcome: "unknown" },
  });
  expect(await store.set(6)).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  expect(set).toHaveBeenCalledTimes(1);
  held.resolve({ status: "accepted", value: undefined });
  await flushMicrotasks();

  expect(store.get()).toMatchObject({ status: "ready", value: 5 });
  expect(await store.set(7)).toEqual({ status: "ready", value: 7 });
  store.close();
});

test("a badge read that started before a write cannot replace its accepted value", async () => {
  const held = createDeferred<number>();

  const store = new BadgeStore({
    supported: true,
    read: readBadge,
    port: () => ({
      read: () => held.promise,
      set: async () => ({ status: "accepted", value: undefined }),
    }),
    guard: () => null,
    started: () => null,
    now: () => 0,
    signal: new AbortController().signal,
    report: () => undefined,
  });

  const read = store.refresh();

  await store.set(9);
  held.resolve(0);
  await read;

  expect(store.get().value).toBe(9);
  store.close();
});

test("queued cancellation captures the owned reference before the caller can mutate it", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<NativeResult<NotificationRef>>();

  mock.controls.display = () => held.promise;

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  const displaying = client.display(request);

  const ref: NotificationRef = {
    namespace: "default",
    owner: "mock",
    id: request.id,
    native: { id: "provider-owned" },
  };

  const cancel = client.scheduled.cancel(ref);

  ref.namespace = "other";
  ref.id = "other";
  ref.native.id = "other";
  held.resolve({ status: "accepted", value: ref });
  await displaying;

  expect(await cancel).toMatchObject({
    status: "submitted",
    ref: {
      namespace: "default",
      id: request.id,
      native: { id: "provider-owned" },
    },
  });
  client.dispose();
});

test("an expired badge deadline never starts a native write", async () => {
  vi.useFakeTimers();

  const set = vi.fn(
    async () =>
      ({
        status: "accepted",
        value: undefined,
      }) satisfies NativeResult<undefined>,
  );

  let time = 1_000;

  const store = new BadgeStore({
    supported: true,
    read: readBadge,
    port: () => ({ read: async () => 0, set }),
    guard: () => null,
    started: () => null,
    now: () => time,
    signal: new AbortController().signal,
    report: () => undefined,
  });

  const write = store.set(7, { timeout: 5 });

  time += 10;

  expect(await write).toMatchObject({
    status: "failed",
    error: { code: "TIMEOUT", outcome: "not-started" },
  });
  expect(set).not.toHaveBeenCalled();
  store.close();
});

test("a permission reader does not need a fabricated request implementation", async () => {
  const mock = createMockAdapter();

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: { ...mock.adapter.descriptor, operations: ["permission.read"] },
    acquire: () => ({
      ports: { permissions: { read: mock.controls.permission } },
      ready: Promise.resolve(undefined),
    }),
  });

  const client = new Chime({ adapter, schema: {} });

  await client.start();

  expect(await client.permissions.request()).toMatchObject({
    status: "unsupported",
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(await client.permissions.refresh()).toMatchObject({ status: "ready" });
  client.dispose();
});

test("automatically generated local event identities survive runtime replacement at the same clock time", async () => {
  const mock = createMockAdapter();

  for (let runtime = 0; runtime < 2; runtime += 1) {
    const client = new Chime({
      adapter: mock.adapter,
      schema,
      now: () => 1000,
    });

    await client.start();
    await client.display(request);
    client.dispose();
  }

  expect(
    new Set(mock.submissions.map((submission) => submission.envelope)).size,
  ).toBe(2);
});

test("a timeout that is not a duration is refused as misuse before anything is queued", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  const at = Date.now() + 60_000;

  const commands: Array<[string, (options: { timeout: number }) => unknown]> = [
    ["display.timeout", (options) => client.display(request, options)],
    [
      "schedule.timeout",
      (options) => client.schedule({ ...request, trigger: { at } }, options),
    ],
    [
      "displayed.timeout",
      (options) => client.displayed.dismiss("logical", options),
    ],
    [
      "scheduled.timeout",
      (options) => client.scheduled.cancel("logical", options),
    ],
    ["badge.set.timeout", (options) => client.badge.set(1, options)],
  ];

  for (const timeout of [Number.NaN, -1]) {
    for (const [operation, command] of commands) {
      await expect(command({ timeout })).rejects.toMatchObject({
        name: "ChimeError",
        code: "INVALID_CONFIGURATION",
        operation,
      });
    }
  }

  // @ts-expect-error A duration is a number of milliseconds.
  await expect(client.display(request, { timeout: "5" })).rejects.toMatchObject(
    { code: "INVALID_CONFIGURATION" },
  );
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a display timeout past the longest timer waits the longest a timer can", async () => {
  vi.useFakeTimers();

  for (const timeout of [Number.POSITIVE_INFINITY, MAX_TIMER_DELAY + 1]) {
    const mock = createMockAdapter();
    const held = createDeferred<NativeResult<NotificationRef>>();
    const settled = vi.fn<(result: SubmissionResult) => void>();

    mock.controls.display = () => held.promise;

    const client = new Chime({
      adapter: mock.adapter,
      schema,
      now: () => 1000,
    });

    await client.start();

    const submission = client.display(request, { timeout }).then(settled);

    await vi.advanceTimersByTimeAsync(MAX_TIMER_DELAY - 1);

    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await submission;

    expect(settled.mock.calls[0]?.[0]).toMatchObject({
      status: "unknown",
      error: { code: "TIMEOUT" },
    });
    client.dispose();
  }
});

test("queued deadlines follow the injected clock, not the system clock", async () => {
  let time = 1_000;

  const mock = createMockAdapter();
  const held = createDeferred<NativeResult<NotificationRef>>();

  mock.controls.display = () => held.promise;

  const client = new Chime({ adapter: mock.adapter, schema, now: () => time });

  await client.start();

  const first = client.display(request);
  const second = client.display(request, { timeout: 5_000 });

  await flushMicrotasks();
  time += 10_000;

  const ref = mock.submissions[0]?.ref;

  if (ref === undefined) {
    throw new Error("The first display never reached the adapter.");
  }

  held.resolve({ status: "accepted", value: ref });
  await first;

  expect(await second).toMatchObject({
    status: "failed",
    error: { code: "TIMEOUT", outcome: "not-started" },
  });
  expect(mock.submissions).toHaveLength(1);
  client.dispose();
});
