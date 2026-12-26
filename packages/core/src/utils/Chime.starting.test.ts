import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { PermissionState } from "src/types/PermissionState";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks } from "src/utils/Chime.fixture";
import { noop } from "src/utils/common/noop";

const schema = { message: z.string() };

afterEach(() => vi.useRealTimers());

const note = (id: string, title = id) =>
  ({
    id,
    type: "message",
    data: "hello",
    content: { title },
  }) satisfies Parameters<
    Chime<typeof schema, NotificationAdapter>["display"]
  >[0];

const authorized: PermissionState = {
  authorization: "authorized",
  canAsk: "yes",
  settings: { alert: "enabled", sound: "enabled", badge: "enabled" },
};

const setup = () => {
  const mock = createMockAdapter();

  const ready: { resolve: () => void; reject: (error: Error) => void } = {
    resolve: noop,
    reject: noop,
  };

  const promise = new Promise<void>((resolve, reject) => {
    ready.resolve = resolve;
    ready.reject = reject;
  });

  mock.controls.ready = () => promise;

  const client = new Chime({ adapter: mock.adapter, schema, now: () => 1_000 });

  return { mock, ready, client };
};

const commands = [
  {
    name: "display",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.display(note("one")),
    failed: { status: "failed" },
    done: { status: "submitted" },
  },
  {
    name: "schedule",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.schedule({ ...note("one"), trigger: { at: 5_000 } }),
    failed: { status: "failed" },
    done: { status: "submitted" },
  },
  {
    name: "displayed.dismiss",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.displayed.dismiss("one"),
    failed: { status: "failed" },
    done: { status: "submitted" },
  },
  {
    name: "scheduled.cancel",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.scheduled.cancel("one"),
    failed: { status: "failed" },
    done: { status: "submitted" },
  },
  {
    name: "displayed.list",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.displayed.list(),
    failed: { status: "failed" },
    done: { status: "ready" },
  },
  {
    name: "scheduled.list",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.scheduled.list(),
    failed: { status: "failed" },
    done: { status: "ready" },
  },
  {
    name: "badge.set",
    run: (client: ReturnType<typeof setup>["client"]) => client.badge.set(2),
    failed: { status: "failed" },
    done: { status: "ready", value: 2 },
  },
  {
    name: "badge.refresh",
    run: (client: ReturnType<typeof setup>["client"]) => client.badge.refresh(),
    failed: { status: "failed" },
    done: { status: "ready", value: 0 },
  },
  {
    name: "permissions.openSettings",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.permissions.openSettings(),
    failed: { status: "failed" },
    done: { status: "submitted" },
  },
  {
    name: "permissions.refresh",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.permissions.refresh(),
    failed: { status: "error" },
    done: { status: "ready", authorization: "authorized" },
  },
  {
    name: "permissions.request",
    run: (client: ReturnType<typeof setup>["client"]) =>
      client.permissions.request(),
    failed: { status: "error" },
    done: { status: "ready", authorization: "authorized" },
  },
  {
    name: "push.register",
    run: (client: ReturnType<typeof setup>["client"]) => client.push.register(),
    failed: { status: "error" },
    done: { status: "ready" },
  },
  {
    name: "push.refresh",
    run: (client: ReturnType<typeof setup>["client"]) => client.push.refresh(),
    failed: { status: "error" },
    done: { status: "ready" },
  },
];

for (const command of commands) {
  test(`${command.name} issued while start is in flight waits for it and then runs`, async () => {
    const { ready, client } = setup();
    const settled = vi.fn();
    const startup = client.start();
    const pending = command.run(client).then(settled);

    await flushMicrotasks();

    expect(settled).not.toHaveBeenCalled();

    ready.resolve();
    await startup;
    await pending;

    expect(settled).toHaveBeenCalledOnce();
    expect(await command.run(client)).toMatchObject(command.done);
    client.dispose();
  });

  test(`${command.name} issued while start is in flight fails with the startup error when start fails`, async () => {
    const { mock, ready, client } = setup();
    const startup = client.start();
    const pending = command.run(client);

    ready.reject(new Error("secret token"));
    await startup;

    const result = await pending;

    expect(result).toMatchObject({
      ...command.failed,
      error: {
        code: "NATIVE_REJECTION",
        operation: "start",
        outcome: "not-started",
      },
    });
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(mock.submissions).toEqual([]);
    expect(mock.calls).toMatchObject({ permission: 0, registration: 0 });
    client.dispose();
  });

  test(`${command.name} issued while start is in flight fails as disposed when the Chime is disposed`, async () => {
    const { mock, client } = setup();

    client.start().catch(() => undefined);

    const pending = command.run(client);

    client.dispose();

    expect(await pending).toMatchObject({
      ...command.failed,
      error: { code: "DISPOSED" },
    });
    expect(mock.submissions).toEqual([]);
  });
}

const laned = commands.filter(({ name }) =>
  ["displayed.dismiss", "scheduled.cancel", "badge.set"].includes(name),
);

for (const command of laned) {
  test(`${command.name} issued in the tick before a start that fails answers the startup error`, async () => {
    const { mock, ready, client } = setup();
    const pending = command.run(client);
    const startup = client.start();

    ready.reject(new Error("secret token"));
    await startup;

    const result = await pending;

    expect(result).toMatchObject({
      ...command.failed,
      error: {
        code: "NATIVE_REJECTION",
        operation: "start",
        outcome: "not-started",
      },
    });
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(mock.submissions).toEqual([]);
    client.dispose();
  });

  test(`${command.name} issued in the tick before a start waits for it and then runs`, async () => {
    const { ready, client } = setup();
    const settled = vi.fn();
    const pending = command.run(client).then(settled);
    const startup = client.start();

    await flushMicrotasks();

    expect(settled).not.toHaveBeenCalled();

    ready.resolve();
    await startup;
    await pending;

    expect(settled).toHaveBeenCalledOnce();
    client.dispose();
  });

  test(`${command.name} issued and never followed by a start is refused as not started`, async () => {
    const { client } = setup();

    expect(await command.run(client)).toMatchObject({
      ...command.failed,
      error: { code: "RUNTIME_NOT_STARTED", outcome: "not-started" },
    });
    client.dispose();
  });
}

test("a display made while start is in flight reaches the SDK once, after startup", async () => {
  const { mock, ready, client } = setup();
  const startup = client.start();
  const pending = client.display(note("one"));

  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);

  ready.resolve();
  await startup;

  expect(await pending).toMatchObject({
    status: "submitted",
    ref: { id: "one" },
  });
  expect(mock.submissions.map(({ ref }) => ref.id)).toEqual(["one"]);
  client.dispose();
});

test("a display that waited for a failed start never reaches the SDK, and a restart works", async () => {
  const { mock, ready, client } = setup();
  const startup = client.start();
  const pending = client.display(note("one"));

  ready.reject(new Error("secret token"));
  await startup;

  expect(await pending).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "start" },
  });
  expect(mock.submissions).toEqual([]);
  expect(await client.display(note("one"))).toMatchObject({
    status: "failed",
    error: { code: "RUNTIME_NOT_STARTED" },
  });

  mock.controls.ready = () => Promise.resolve();

  expect(await client.start()).toEqual({ status: "active" });
  expect(await client.display(note("one"))).toMatchObject({
    status: "submitted",
  });
  client.dispose();
});

test("two commands for one id issued during start run in call order", async () => {
  const { mock, ready, client } = setup();
  const log: string[] = [];
  const startup = client.start();

  const first = client.display(note("one", "first")).then((result) => {
    log.push(`first ${result.status}`);
  });

  const second = client.display(note("one", "second")).then((result) => {
    log.push(`second ${result.status}`);
  });

  const third = client.displayed.dismiss("one").then((result) => {
    log.push(`dismiss ${result.status}`);
  });

  await flushMicrotasks();
  ready.resolve();
  await startup;
  await Promise.all([first, second, third]);

  expect(mock.submissions.map(({ content }) => content.title)).toEqual([
    "first",
    "second",
  ]);
  expect(log).toEqual([
    "first submitted",
    "second submitted",
    "dismiss submitted",
  ]);
  expect(await client.displayed.list()).toMatchObject({
    value: { refs: [] },
  });
  client.dispose();
});

test("a caller that aborts while waiting for start is cancelled, and the SDK is never called", async () => {
  const { mock, ready, client } = setup();
  const controller = new AbortController();
  const startup = client.start();
  const pending = client.display(note("one"), { signal: controller.signal });

  await flushMicrotasks();
  controller.abort();

  expect(await pending).toMatchObject({
    status: "failed",
    error: { code: "CANCELLED", outcome: "not-started" },
  });
  ready.resolve();
  await startup;
  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a call that waits for start past its own timeout fails as TIMEOUT, not started", async () => {
  vi.useFakeTimers();

  const { mock, ready, client } = setup();
  const startup = client.start();
  const pending = client.display(note("one"), { timeout: 50 });

  await vi.advanceTimersByTimeAsync(50);

  expect(await pending).toMatchObject({
    status: "failed",
    error: { code: "TIMEOUT", outcome: "not-started" },
  });
  ready.resolve();
  await startup;
  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("permissions.request right after an unawaited start shows its prompt exactly once", async () => {
  const { mock, ready, client } = setup();
  const read = vi.fn(() => Promise.resolve(authorized));

  mock.controls.permission = read;

  const startup = client.start();
  const request = client.permissions.request();

  ready.resolve();
  await startup;

  expect(await request).toMatchObject({
    status: "ready",
    authorization: "authorized",
  });
  expect(mock.calls.permission).toBe(1);
  expect(read).toHaveBeenCalledOnce();
  client.dispose();
});

test("push.register right after an unawaited start registers once, and joins a second call", async () => {
  const { mock, ready, client } = setup();
  const startup = client.start();
  const first = client.push.register();
  const second = client.push.register();

  ready.resolve();
  await startup;

  const [one, two] = await Promise.all([first, second]);

  expect(one).toBe(two);
  expect(one).toMatchObject({ status: "ready" });
  expect(mock.calls.registration).toBe(1);
  client.dispose();
});

test("a start that fails because the adapter throws on attach fails the waiting command with the startup error", async () => {
  const mock = createMockAdapter();

  mock.controls.acquire = () => {
    throw new Error("secret token");
  };

  const client = new Chime({ adapter: mock.adapter, schema });
  const startup = client.start();
  const request = client.permissions.request();
  const display = client.display(note("one"));

  expect(await startup).toMatchObject({ status: "failed" });
  expect(await request).toMatchObject({
    status: "error",
    error: { code: "NATIVE_REJECTION", operation: "start" },
  });
  expect(await display).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "start" },
  });
  expect(mock.calls.permission).toBe(0);
  client.dispose();
});

test("core-presented notifications of a headless background handler do not wait for start", async () => {
  const mock = createMockAdapter();
  const present = vi.fn<(request: NativeNotificationRequest) => void>();
  const client = new Chime({ adapter: mock.adapter, schema });

  mock.controls.display = (request) => {
    present(request);

    return Promise.resolve({ status: "accepted", value: request.ref });
  };

  await client.registerBackgroundHandler(async (_event, context) => {
    await context.present({ title: "New message" });
  });
  await mock.background({
    payload: '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}',
    content: {},
    native: {},
    ref: null,
    origin: "remote",
    occurrence: { id: "o1", confidence: "native" },
    provenance: "live",
    presentation: "application-controlled",
    expires: null,
  });

  expect(present).toHaveBeenCalledOnce();
  expect(client.status.get().state).toBe("idle");
  client.dispose();
});
