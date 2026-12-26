import { expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { NativePorts } from "src/types/NativePorts";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { Operation } from "src/types/Operation";
import type { PermissionState } from "src/types/PermissionState";
import { Chime } from "src/utils/Chime";
import { ChimeError } from "src/utils/ChimeError";
import { flushMicrotasks } from "src/utils/Chime.fixture";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";

const schema = { message: z.string() };

const operations: Operation[] = [
  "permission.read",
  "permission.request",
  "settings.open",
  "push.register",
  "push.refresh",
  "display",
  "schedule",
  "displayed.list",
  "displayed.dismiss",
  "scheduled.list",
  "scheduled.cancel",
  "badge.read",
  "badge.set",
];

const authorized: PermissionState = {
  authorization: "authorized",
  canAsk: "yes",
  settings: { alert: "enabled", sound: "enabled", badge: "enabled" },
};

const note = {
  id: "one",
  type: "message",
  data: "hello",
  content: { title: "Hello" },
} satisfies Parameters<Chime<typeof schema, NotificationAdapter>["display"]>[0];

const secret = () => new Error("secret token");

const adapt = (ports: NativePorts, ready = Promise.resolve()) =>
  createNotificationAdapter({
    native: {},
    descriptor: {
      id: "local",
      operations,
      resources: [],
      actions: { foreground: true, background: false, text: false },
    },
    acquire: () => ({ ports, ready }),
  });

type Site = {
  operation: string;
  ports: (boom: Error) => NativePorts;
  run: (
    client: Chime<typeof schema, ReturnType<typeof adapt>>,
  ) => Promise<unknown>;
};

const sites: Site[] = [
  {
    operation: "display",
    ports: (boom) => ({ display: () => Promise.reject(boom) }),
    run: (client) => client.display(note),
  },
  {
    operation: "schedule",
    ports: (boom) => ({ schedule: () => Promise.reject(boom) }),
    run: (client) => client.schedule({ ...note, trigger: { at: 5_000 } }),
  },
  {
    operation: "displayed.dismiss",
    ports: (boom) => ({
      displayed: {
        list: () => Promise.resolve({ refs: [], completeness: "complete" }),
        dismiss: () => Promise.reject(boom),
      },
    }),
    run: (client) => client.displayed.dismiss("one"),
  },
  {
    operation: "scheduled.cancel",
    ports: (boom) => ({
      scheduled: {
        list: () => Promise.resolve({ refs: [], completeness: "complete" }),
        cancel: () => Promise.reject(boom),
      },
    }),
    run: (client) => client.scheduled.cancel("one"),
  },
  {
    operation: "displayed.list",
    ports: (boom) => ({
      displayed: {
        list: () => Promise.reject(boom),
        dismiss: () =>
          Promise.resolve({ status: "accepted", value: undefined }),
      },
    }),
    run: (client) => client.displayed.list(),
  },
  {
    operation: "scheduled.list",
    ports: (boom) => ({
      scheduled: {
        list: () => Promise.reject(boom),
        cancel: () => Promise.resolve({ status: "accepted", value: undefined }),
      },
    }),
    run: (client) => client.scheduled.list(),
  },
  {
    operation: "badge.read",
    ports: (boom) => ({
      badge: {
        read: () => Promise.reject(boom),
        set: () => Promise.resolve({ status: "accepted", value: undefined }),
      },
    }),
    run: (client) => client.badge.refresh(),
  },
  {
    operation: "badge.set",
    ports: (boom) => ({
      badge: {
        read: () => Promise.resolve(0),
        set: () => Promise.reject(boom),
      },
    }),
    run: (client) => client.badge.set(1),
  },
  {
    operation: "permissions.read",
    ports: (boom) => ({ permissions: { read: () => Promise.reject(boom) } }),
    run: (client) => client.permissions.refresh(),
  },
  {
    operation: "permissions.request",
    ports: (boom) => ({
      permissions: {
        read: () => Promise.resolve(authorized),
        request: () => Promise.reject(boom),
      },
    }),
    run: (client) => client.permissions.request(),
  },
  {
    operation: "permissions.settings",
    ports: (boom) => ({
      permissions: {
        read: () => Promise.resolve(authorized),
        settings: () => Promise.reject(boom),
      },
    }),
    run: (client) => client.permissions.openSettings(),
  },
  {
    operation: "push.register",
    ports: (boom) => ({
      push: {
        register: () => Promise.reject(boom),
        refresh: () => Promise.reject(boom),
      },
    }),
    run: (client) => client.push.register(),
  },
  {
    operation: "push.refresh",
    ports: (boom) => ({
      push: {
        register: () => Promise.reject(boom),
        refresh: () => Promise.reject(boom),
      },
    }),
    run: (client) => client.push.refresh(),
  },
];

for (const site of sites) {
  test(`a native rejection at ${site.operation} reaches onNativeError raw, and only there`, async () => {
    const boom = secret();

    const onNativeError =
      vi.fn<(error: unknown, context: { operation: string }) => void>();

    const client = new Chime({
      adapter: adapt(site.ports(boom)),
      schema,
      now: () => 1_000,
      onNativeError,
      diagnostics: { history: 20 },
    });

    await client.start();
    await flushMicrotasks();
    onNativeError.mockClear();

    const result = await site.run(client);

    expect(onNativeError).toHaveBeenCalledOnce();
    expect(onNativeError.mock.calls[0]?.[0]).toBe(boom);
    expect(onNativeError.mock.calls[0]?.[1]).toEqual({
      operation: site.operation,
    });
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(JSON.stringify(client.diagnostics.get())).not.toContain("secret");
    expect(JSON.stringify(client.permissions.get())).not.toContain("secret");
    expect(JSON.stringify(client.push.get())).not.toContain("secret");
    client.dispose();
  });
}

test("a native call that throws instead of rejecting is reported the same way", async () => {
  const boom = secret();
  const onNativeError = vi.fn();

  const client = new Chime({
    adapter: adapt({
      display: () => {
        throw boom;
      },
    }),
    schema,
    onNativeError,
  });

  await client.start();

  expect(await client.display(note)).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", outcome: "unknown" },
  });
  expect(onNativeError).toHaveBeenCalledExactlyOnceWith(boom, {
    operation: "display",
  });
  client.dispose();
});

test("a notification the core presents itself reports a failing display too", async () => {
  const boom = secret();
  const onNativeError = vi.fn();
  const mock = createMockAdapter({ schema });

  mock.controls.display = () => Promise.reject(boom);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    onNativeError,
    foreground: () => ({ action: "present" }),
  });

  await client.start();
  mock.receive({
    type: "message",
    data: "hello",
    content: { title: "Hello" },
    presentation: "application-controlled",
  });
  await flushMicrotasks();
  await flushMicrotasks();

  expect(onNativeError).toHaveBeenCalledExactlyOnceWith(boom, {
    operation: "display",
  });
  client.dispose();
});

test("the launch notification read, the readiness promise and an attach that throws are reported", async () => {
  const initial = secret();
  const ready = secret();
  const attach = secret();
  const onNativeError = vi.fn();
  const mock = createMockAdapter();

  mock.controls.initial = () => Promise.reject(initial);

  const first = new Chime({ adapter: mock.adapter, schema, onNativeError });

  await first.start();
  await flushMicrotasks();
  first.dispose();

  const notReady = createMockAdapter();

  notReady.controls.ready = () => Promise.reject(ready);

  const second = new Chime({
    adapter: notReady.adapter,
    schema,
    onNativeError,
  });

  await second.start();
  second.dispose();

  const throwing = createMockAdapter();

  throwing.controls.acquire = () => {
    throw attach;
  };

  const third = new Chime({ adapter: throwing.adapter, schema, onNativeError });

  await third.start();
  third.dispose();

  expect(onNativeError.mock.calls).toEqual([
    [initial, { operation: "initial" }],
    [ready, { operation: "start" }],
    [attach, { operation: "start" }],
  ]);
});

test("a background registration the SDK refuses is reported as background", async () => {
  const boom = secret();
  const onNativeError = vi.fn();

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "headless",
      operations: ["background"],
      resources: [],
      actions: { foreground: true, background: true, text: false },
    },
    acquire: () => ({
      ports: {},
      ready: Promise.resolve(),
      background: () => Promise.reject(boom),
    }),
  });

  const client = new Chime({ adapter, schema, onNativeError });

  expect(await client.registerBackgroundHandler(() => undefined)).toMatchObject(
    { status: "failed", error: { code: "NATIVE_REJECTION" } },
  );
  expect(onNativeError).toHaveBeenCalledExactlyOnceWith(boom, {
    operation: "background",
  });
  client.dispose();
});

test("a rejection that is already a ChimeError is not native text and is not reported", async () => {
  const onNativeError = vi.fn();

  const client = new Chime({
    adapter: adapt({
      display: () =>
        Promise.reject(
          new ChimeError({
            code: "UNSUPPORTED_OPERATION",
            operation: "display",
          }),
        ),
    }),
    schema,
    onNativeError,
  });

  await client.start();

  expect(await client.display(note)).toMatchObject({
    error: { code: "UNSUPPORTED_OPERATION" },
  });
  expect(onNativeError).not.toHaveBeenCalled();
  client.dispose();
});

test("a callback that throws is contained and recorded as an observer failure", async () => {
  const mock = createMockAdapter();

  mock.controls.registration = () => Promise.reject(secret());

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 20 },
    onNativeError: () => {
      throw new Error("the logger broke");
    },
  });

  await client.start();

  const snapshot = await client.push.register();

  expect(snapshot).toMatchObject({
    status: "error",
    error: { code: "NATIVE_REJECTION", operation: "push.register" },
  });
  expect(client.diagnostics.get().history.map((entry) => entry.code)).toContain(
    "observer.failed",
  );
  client.dispose();
});

test("an error from a call that went through onNativeError carries no cause", async () => {
  const boom = secret();
  const mock = createMockAdapter();

  mock.controls.registration = () => Promise.reject(boom);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    onNativeError: () => undefined,
  });

  await client.start();

  const { error } = await client.push.register();

  expect(error).toBeInstanceOf(ChimeError);
  expect(error === null ? false : "cause" in error).toBe(false);
  expect(error?.message).not.toContain("secret");
  client.dispose();
});

test("without the option nothing is wrapped: errors are classified as before", async () => {
  const mock = createMockAdapter();

  mock.controls.registration = () => Promise.reject(secret());

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  expect(await client.push.register()).toMatchObject({
    status: "error",
    error: { code: "NATIVE_REJECTION", operation: "push.register" },
  });
  client.dispose();
});
