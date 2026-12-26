import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { Chime } from "src/utils/Chime";
import { ChimeError } from "src/utils/ChimeError";
import { flushMicrotasks, observation, press } from "src/utils/Chime.fixture";
import { testNotificationAdapter } from "src/testing/testNotificationAdapter";
import type { AdapterContext } from "src/types/AdapterContext";
import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import type { AdapterSink } from "src/types/AdapterSink";
import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NativePorts } from "src/types/NativePorts";
import type { NativeResult } from "src/types/NativeResult";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationRef } from "src/types/NotificationRef";
import type { Operation } from "src/types/Operation";
import type { PermissionState } from "src/types/PermissionState";
import type { RegistrationState } from "src/types/RegistrationState";
import { createDeferred } from "src/utils/common/createDeferred";
import { combine } from "src/utils/combine";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";

type FakeEndpoint = { provider: "fake"; kind: "token"; value: string };

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

const granted: PermissionState = {
  authorization: "authorized",
  canAsk: "yes",
  settings: { alert: "enabled", sound: "enabled", badge: "enabled" },
};

const registered: RegistrationState<FakeEndpoint> = {
  endpoints: [{ provider: "fake", kind: "token", value: "token-1" }],
  freshness: "current",
  subscription: "not-applicable",
};

afterEach(() => vi.useRealTimers());

const noopSink: AdapterSink = {
  interaction: () => undefined,
  foreground: () => "delegate-original",
  background: () => Promise.resolve(undefined),
  registration: () => undefined,
  error: () => undefined,
};

const fake = ({
  id,
  operations,
  actions = { foreground: true, background: true, text: false },
  ports = {},
  ready = Promise.resolve(undefined),
  background,
  log = [],
  onAcquire = () => {},
}: {
  id: string;
  operations: Operation[];
  actions?: AdapterDescriptor["actions"];
  ports?: NativePorts<FakeEndpoint>;
  ready?: Promise<undefined>;
  background?: () => Promise<undefined>;
  log?: string[];
  onAcquire?: () => void;
}) => {
  const sdk = { id };
  const contexts: AdapterContext<FakeEndpoint>[] = [];

  const adapter = createNotificationAdapter<
    { id: string },
    FakeEndpoint,
    object
  >({
    native: sdk,
    descriptor: {
      id,
      operations,
      resources: [{ key: sdk, name: "notifications" }],
      actions,
    },
    acquire: (context) => {
      contexts.push(context);
      context.cleanup(() => {
        log.push(`cleanup ${id}`);
      });
      onAcquire();

      return {
        ports,
        ready,
        ...(background === undefined ? {} : { background }),
      };
    },
  });

  const sink = () => {
    const context = contexts.at(-1);

    if (context === undefined) {
      throw new Error(`${id} has not been acquired.`);
    }

    return context.sink;
  };

  return { adapter, sdk, contexts, sink };
};

const createRejectable = () => {
  let fail: (error: Error) => undefined = () => undefined;

  const promise = new Promise<undefined>((_resolve, reject) => {
    fail = (error) => {
      reject(error);

      return undefined;
    };
  });

  return { promise, fail };
};

const transportOperations: Operation[] = ["push.register", "push.refresh"];
const presenterOperations: Operation[] = ["display"];

const connect = (adapter: NotificationAdapter) =>
  adapter.acquire({
    namespace: "test",
    owner: adapter.descriptor.id,
    definitions: new Map(),
    now: () => 1000,
    active: () => true,
    cleanup: () => undefined,
    sink: noopSink,
  });

const configurationError = (create: () => NotificationAdapter) => {
  try {
    create();
  } catch (error) {
    return error;
  }

  throw new Error("combine accepted an invalid pair.");
};

type FakeOptions = Parameters<typeof fake>[0];

const idle = () => Promise.resolve(undefined);

const pair = ({
  transport = {},
  presenter = {},
  namespace,
}: {
  transport?: Partial<FakeOptions>;
  presenter?: Partial<FakeOptions>;
  namespace?: string;
} = {}) => {
  const first = fake({
    id: "push",
    operations: transportOperations,
    ...transport,
  });

  const second = fake({
    id: "local",
    operations: presenterOperations,
    ...presenter,
  });

  const adapter = combine({
    transport: first.adapter,
    presenter: second.adapter,
  });

  const client = new Chime({
    schema,
    adapter,
    ...(namespace === undefined ? {} : { namespace }),
  });

  return { transport: first, presenter: second, adapter, client };
};

test("pairs must register push and display", () => {
  const transport = fake({ id: "push", operations: transportOperations });
  const presenter = fake({ id: "local", operations: presenterOperations });

  const cases: Array<[NotificationAdapter, NotificationAdapter, RegExp]> = [
    [
      fake({ id: "silent", operations: ["permission.read"] }).adapter,
      presenter.adapter,
      /"silent" does not declare push.register/,
    ],
    [
      transport.adapter,
      fake({ id: "quiet", operations: ["push.register"] }).adapter,
      /"quiet" does not declare display/,
    ],
  ];

  for (const [first, second, message] of cases) {
    const error = configurationError(() =>
      combine({ transport: first, presenter: second }),
    );

    expect(error).toMatchObject({
      name: "ChimeError",
      code: "INVALID_CONFIGURATION",
      operation: "combine",
    });
    expect(String(error)).toMatch(message);
  }

  expect(transport.contexts).toEqual([]);
  expect(presenter.contexts).toEqual([]);
});

test("the same adapter on both sides fails to start on its duplicated claim", async () => {
  const both = fake({
    id: "both",
    operations: [...transportOperations, ...presenterOperations],
  });

  const client = new Chime({
    schema,
    adapter: combine({ transport: both.adapter, presenter: both.adapter }),
  });

  expect(await client.start()).toMatchObject({
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  });
  expect(both.contexts).toEqual([]);
  client.dispose();
});

test("the descriptor combines identity, claims, actions and schedule", () => {
  const transport = fake({
    id: "push",
    operations: transportOperations,
    actions: { foreground: false, background: false, text: false },
  });

  const presenter = fake({
    id: "local",
    operations: presenterOperations,
    actions: { foreground: true, background: false, text: true },
  });

  const adapter = combine({
    transport: transport.adapter,
    presenter: presenter.adapter,
  });

  expect(adapter.descriptor).toEqual({
    id: "push+local",
    operations: ["push.register", "push.refresh", "display"],
    resources: [
      { key: transport.sdk, name: "notifications" },
      { key: presenter.sdk, name: "notifications" },
    ],
    actions: { foreground: true, background: false, text: true },
  });
  expect(Object.isFrozen(adapter.descriptor)).toBe(true);
  expect(Object.isFrozen(adapter.descriptor.operations)).toBe(true);
  expect(adapter.native).toEqual({
    transport: transport.sdk,
    presenter: presenter.sdk,
  });
  expect(adapter.native.transport).toBe(transport.sdk);
  expect(adapter.native.presenter).toBe(presenter.sdk);
});

test("operations belong to one owner and a presenter that reads permission owns all permission operations", () => {
  const transport = fake({
    id: "push",
    operations: [
      "permission.read",
      "permission.request",
      "schedule",
      "push.register",
      "background",
    ],
  });

  const presenter = fake({
    id: "local",
    operations: [
      "push.refresh",
      "permission.read",
      "display",
      "badge.set",
      "background",
    ],
  });

  const { descriptor } = combine({
    transport: transport.adapter,
    presenter: presenter.adapter,
  });

  expect(descriptor.operations).toEqual([
    "push.register",
    "background",
    "permission.read",
    "display",
    "badge.set",
  ]);
});

test("a transport that reads permission owns the permission operations when the presenter cannot", () => {
  const transport = fake({
    id: "push",
    operations: ["permission.read", "permission.request", "push.register"],
  });

  const presenter = fake({
    id: "local",
    operations: ["permission.request", "settings.open", "display"],
  });

  const { descriptor } = combine({
    transport: transport.adapter,
    presenter: presenter.adapter,
  });

  expect(descriptor.operations).toEqual([
    "permission.read",
    "permission.request",
    "push.register",
    "display",
  ]);

  const neither = combine({
    transport: fake({ id: "push", operations: ["push.register"] }).adapter,
    presenter: fake({
      id: "local",
      operations: ["permission.request", "display"],
    }).adapter,
  });

  expect(neither.descriptor.operations).toEqual(["push.register", "display"]);
});

test("the permission owner supplies the permission port, the transport push and the presenter everything else", () => {
  const read = vi.fn(() => Promise.resolve(granted));
  const other = vi.fn(() => Promise.resolve(granted));
  const refresh = vi.fn(() => Promise.resolve(registered));
  const display = vi.fn();
  const stray = vi.fn();

  const transport = fake({
    id: "push",
    operations: ["permission.read", "push.register", "push.refresh"],
    ports: {
      permissions: { read: other },
      push: { register: refresh, refresh },
      display: stray,
      badge: { read: stray, set: stray },
    },
  });

  const presenter = fake({
    id: "local",
    operations: ["permission.read", "display"],
    ports: {
      permissions: { read },
      push: { register: stray, refresh: stray },
      initial: () => Promise.resolve(null),
      display,
      schedule: stray,
      displayed: { list: stray, dismiss: stray },
      scheduled: { list: stray, cancel: stray },
    },
  });

  const { ports } = connect(
    combine({ transport: transport.adapter, presenter: presenter.adapter }),
  );

  expect(Object.keys(ports).sort()).toEqual(
    [
      "display",
      "displayed",
      "initial",
      "permissions",
      "push",
      "schedule",
      "scheduled",
    ].sort(),
  );
  expect(ports.permissions?.read).toBe(read);
  expect(ports.push?.register).toBe(refresh);
  expect(ports.display).toBe(display);
  expect(ports.badge).toBeUndefined();
});

test("a transport permission port is used when the transport owns permission", () => {
  const read = vi.fn(() => Promise.resolve(granted));

  const { ports } = connect(
    combine({
      transport: fake({
        id: "push",
        operations: ["permission.read", "push.register"],
        ports: { permissions: { read } },
      }).adapter,
      presenter: fake({
        id: "local",
        operations: ["display"],
        ports: { permissions: { read: vi.fn(() => Promise.resolve(granted)) } },
      }).adapter,
    }),
  );

  expect(ports.permissions?.read).toBe(read);
});

test("startup reads permission from the owner and refreshes registration from the transport", async () => {
  const transportRead = vi.fn(() => Promise.resolve(granted));
  const presenterRead = vi.fn(() => Promise.resolve(granted));
  const register = vi.fn(() => Promise.resolve(registered));

  const { client } = pair({
    transport: {
      operations: ["permission.read", "push.register"],
      ports: {
        permissions: { read: transportRead },
        push: { register, refresh: register },
      },
    },
    presenter: {
      operations: ["permission.read", "display"],
      ports: { permissions: { read: presenterRead } },
    },
  });

  await client.start();
  await client.push.register();

  expect(presenterRead).toHaveBeenCalledTimes(1);
  expect(transportRead).not.toHaveBeenCalled();
  expect(register).toHaveBeenCalledTimes(1);
  expect(client.permissions.get().status).toBe("ready");
  expect(client.push.get().endpoints).toEqual(registered.endpoints);
  client.dispose();
});

test("children receive the shared context and the combined owner", async () => {
  const { client, transport, presenter } = pair({ namespace: "app" });

  await client.start();

  const [first] = transport.contexts;
  const [second] = presenter.contexts;

  expect(first?.owner).toBe("push+local");
  expect(second?.owner).toBe("push+local");
  expect(first?.namespace).toBe("app");
  expect(second?.namespace).toBe("app");
  expect(first?.definitions).toBe(second?.definitions);
  client.dispose();
});

test("a transport interaction is dropped while a presenter interaction reaches the queue", async () => {
  const { client, transport, presenter } = pair();
  const interactions = vi.fn();

  client.events.on("interaction", interactions);
  await client.start();
  transport.sink().interaction(press());

  expect(client.interactions.get()).toEqual([]);
  expect(interactions).not.toHaveBeenCalled();
  presenter.sink().interaction(press());

  expect(client.interactions.get()).toHaveLength(1);
  expect(interactions).toHaveBeenCalledTimes(1);
  client.dispose();
});

test("background interactions from the transport are dropped but its observations reach the handler", async () => {
  const { client, transport, presenter } = pair({
    transport: {
      operations: [...transportOperations, "background"],
      background: idle,
    },
    presenter: {
      operations: [...presenterOperations, "background"],
      background: idle,
    },
  });

  const received: string[] = [];

  await client.registerBackgroundHandler((event) => {
    received.push(event.kind);
  });
  await transport.sink().background(press());

  expect(client.interactions.get()).toEqual([]);
  await transport.sink().background(observation());

  expect(received).toEqual(["received"]);
  await presenter.sink().background(press());

  expect(client.interactions.get()).toHaveLength(1);
  client.dispose();
});

test("registration from the transport updates push state and registration from the presenter is dropped", async () => {
  const { client, transport, presenter } = pair();
  const changes = vi.fn();

  client.events.on("registrationChanged", changes);
  await client.start();
  presenter.sink().registration(registered);

  expect(client.push.get().endpoints).toEqual([]);
  expect(changes).not.toHaveBeenCalled();
  transport.sink().registration(registered);

  expect(client.push.get().endpoints).toEqual(registered.endpoints);
  expect(changes).toHaveBeenCalledTimes(1);
  client.dispose();
});

test("notifications from either child reach the same event stream", async () => {
  const { client, transport, presenter } = pair();
  const heard: string[] = [];

  client.events.on("received", ({ notification }) => {
    heard.push(notification.type);
  });
  await client.start();
  transport.sink().foreground(observation());
  presenter
    .sink()
    .foreground(
      observation({ occurrence: { id: "two", confidence: "native" } }),
    );

  expect(heard).toEqual(["message", "message"]);
  client.dispose();
});

test("disposal releases both children in reverse order and silences retained callbacks", async () => {
  const log: string[] = [];

  const { client, transport, presenter } = pair({
    transport: { log },
    presenter: { log },
  });

  const events = vi.fn();

  client.events.on("received", events);
  client.events.on("error", events);
  await client.start();

  const retained = [transport.sink(), presenter.sink()];

  client.dispose();

  expect(log).toEqual(["cleanup local", "cleanup push"]);

  for (const sink of retained) {
    sink.interaction(press());
    sink.registration(registered);
    sink.error(new ChimeError({ code: "NATIVE_REJECTION", operation: "late" }));

    expect(sink.foreground(observation())).toBe("suppress-original");
    expect(await sink.background(observation())).toBeUndefined();
  }

  expect(events).not.toHaveBeenCalled();
  expect(client.interactions.get()).toEqual([]);
  expect(client.push.get().endpoints).toEqual([]);
  expect(log).toEqual(["cleanup local", "cleanup push"]);
});

test("disposal during transport acquisition prevents acquiring the presenter", async () => {
  const log: string[] = [];

  let dispose: () => void = () => {};

  const { client, presenter } = pair({
    transport: { log, onAcquire: () => dispose() },
    presenter: { log },
  });

  dispose = client.dispose;

  expect(await client.start()).toMatchObject({ status: "failed" });
  expect(presenter.contexts).toEqual([]);
  expect(log).toEqual(["cleanup push"]);
});

test("a presenter that fails to attach releases the transport and fails startup", async () => {
  const log: string[] = [];
  const transport = fake({ id: "push", operations: transportOperations, log });

  const presenter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "local",
      operations: presenterOperations,
      resources: [],
      actions: { foreground: true, background: true, text: false },
    },
    acquire: () => {
      throw new Error("native module missing");
    },
  });

  const client = new Chime({
    schema,
    adapter: combine({ transport: transport.adapter, presenter }),
  });

  expect(await client.start()).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION" },
  });
  expect(log).toEqual(["cleanup push"]);
  client.dispose();
});

test("a transport readiness that rejects after the presenter failed to attach is not left unhandled", async () => {
  const unhandled: unknown[] = [];

  const record = (reason: unknown) => {
    unhandled.push(reason);
  };

  process.on("unhandledRejection", record);

  try {
    const transport = fake({
      id: "push",
      operations: transportOperations,
      ready: new Promise<undefined>((_resolve, reject) => {
        setTimeout(() => reject(new Error("late secret")), 5);
      }),
    });

    const presenter = createNotificationAdapter({
      native: {},
      descriptor: {
        id: "local",
        operations: presenterOperations,
        resources: [],
        actions: { foreground: true, background: true, text: false },
      },
      acquire: () => {
        throw new Error("native module missing");
      },
    });

    const client = new Chime({
      schema,
      adapter: combine({ transport: transport.adapter, presenter }),
    });

    expect(await client.start()).toMatchObject({ status: "failed" });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(unhandled).toEqual([]);
    client.dispose();
  } finally {
    process.off("unhandledRejection", record);
  }
});

test("startup waits for both children and fails when either fails", async () => {
  const slow = createDeferred<undefined>();
  const failing = createRejectable();

  const { client } = pair({
    transport: { ready: slow.promise },
    presenter: { ready: failing.promise },
  });

  const settled = vi.fn();
  const startup = client.start();
  const tracked = startup.then(settled);

  slow.resolve(undefined);
  await flushMicrotasks();

  expect(settled).not.toHaveBeenCalled();
  failing.fail(new Error("channel creation failed"));
  await tracked;

  expect(await startup).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION" },
  });
  client.dispose();
});

test("startup is active only after both children are ready", async () => {
  const first = createDeferred<undefined>();
  const second = createDeferred<undefined>();

  const { client } = pair({
    transport: { ready: first.promise },
    presenter: { ready: second.promise },
  });

  const settled = vi.fn();
  const startup = client.start();
  const tracked = startup.then(settled);

  second.resolve(undefined);
  await flushMicrotasks();

  expect(settled).not.toHaveBeenCalled();
  expect(client.status.get().state).toBe("starting");
  first.resolve(undefined);
  await tracked;

  expect(await startup).toEqual({ status: "active" });
  client.dispose();
});

test("background registration runs every child that declares background", async () => {
  const transportBackground = vi.fn(idle);
  const presenterBackground = vi.fn(idle);
  const skipped = vi.fn(idle);

  const single = pair({
    transport: {
      operations: [...transportOperations, "background"],
      background: transportBackground,
    },
    presenter: { background: skipped },
  });

  expect(single.adapter.descriptor.operations).toContain("background");
  expect(await single.client.registerBackgroundHandler(idle)).toEqual({
    status: "registered",
  });
  expect(transportBackground).toHaveBeenCalledTimes(1);
  expect(skipped).not.toHaveBeenCalled();
  single.client.dispose();

  const both = pair({
    transport: {
      operations: [...transportOperations, "background"],
      background: transportBackground,
    },
    presenter: {
      operations: [...presenterOperations, "background"],
      background: presenterBackground,
    },
  });

  expect(await both.client.registerBackgroundHandler(idle)).toEqual({
    status: "registered",
  });
  expect(transportBackground).toHaveBeenCalledTimes(2);
  expect(presenterBackground).toHaveBeenCalledTimes(1);
  both.client.dispose();
});

test("combined connections declare no background implementation when neither child does", () => {
  expect(connect(pair().adapter).background).toBeUndefined();
});

test("background bootstrap observes every child failure even when one throws synchronously", async () => {
  const rejected = vi.fn(() => Promise.reject(new Error("transport")));

  const { client } = pair({
    transport: {
      operations: [...transportOperations, "background"],
      background: rejected,
    },
    presenter: {
      operations: [...presenterOperations, "background"],
      background: () => {
        throw new Error("presenter");
      },
    },
  });

  expect(await client.registerBackgroundHandler(idle)).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION" },
  });
  expect(rejected).toHaveBeenCalledTimes(1);
  client.dispose();
});

test("a child that declares background without implementing it cannot register", async () => {
  const { client } = pair({
    presenter: { operations: [...presenterOperations, "background"] },
  });

  expect(await client.registerBackgroundHandler(idle)).toMatchObject({
    status: "failed",
    error: { code: "INVALID_CONFIGURATION" },
  });
  client.dispose();
});

test("disposal during background bootstrap prevents the next child's callback", async () => {
  const presenterBackground = vi.fn(idle);

  let dispose: () => void = () => {};

  const { client } = pair({
    transport: {
      operations: [...transportOperations, "background"],
      background: () => {
        dispose();

        return Promise.resolve(undefined);
      },
    },
    presenter: {
      operations: [...presenterOperations, "background"],
      background: presenterBackground,
    },
  });

  dispose = client.dispose;

  expect(await client.registerBackgroundHandler(idle)).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(presenterBackground).not.toHaveBeenCalled();
});

test("the presenter's actions govern the client", async () => {
  const { adapter, client } = pair({
    transport: {
      actions: { foreground: true, background: true, text: true },
    },
    presenter: {
      operations: [...presenterOperations, "schedule"],
      actions: { foreground: false, background: false, text: false },
    },
  });

  expect(
    () =>
      new Chime({
        adapter,
        schema: {
          message: {
            schema: z.string(),
            actions: { open: { title: "Open", execution: "foreground" } },
          },
        },
      }),
  ).toThrow(
    'push+local cannot run foreground actions, but "message" declares the action "open"',
  );
  await client.start();
  client.dispose();
});

test("references are minted and decoded under the combined owner", async () => {
  const display = vi.fn(
    (
      request: NativeNotificationRequest,
    ): Promise<NativeResult<NotificationRef>> =>
      Promise.resolve({ status: "accepted", value: request.ref }),
  );

  const { client } = pair({ presenter: { ports: { display } } });

  await client.start();

  const result = await client.display({
    id: "one",
    type: "message",
    data: { conversation: { id: "1" } },
    content: { title: "Hello" },
  });

  expect(result.status).toBe("submitted");
  expect(display.mock.calls[0]?.[0].ref.owner).toBe("push+local");
  client.dispose();
});

test("client.native carries both SDK handles once started", async () => {
  const { client, transport, presenter } = pair();

  expect(client.native).toEqual({ status: "unavailable" });
  await client.start();

  const { native } = client;

  expect(native.status).toBe("available");

  if (native.status === "available") {
    expect(native.adapter.transport).toBe(transport.sdk);
    expect(native.adapter.presenter).toBe(presenter.sdk);
  }

  client.dispose();
  expect(client.native).toEqual({ status: "unavailable" });
});

const conformance = () => {
  const listeners = new Set<() => undefined>();

  const subscribe = (id: string, context: AdapterContext) => {
    const listener = () => {
      context.sink.foreground(
        observation({ occurrence: { id, confidence: "native" } }),
      );

      return undefined;
    };

    listeners.add(listener);
    context.cleanup(() => {
      listeners.delete(listener);
    });
  };

  const transport = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "push",
      operations: ["push.register", "push.refresh", "background"],
      resources: [],
      actions: { foreground: false, background: false, text: false },
    },
    acquire: (context) => {
      subscribe("push", context);

      return {
        ready: Promise.resolve(undefined),
        background: () => Promise.resolve(undefined),
        ports: {
          push: {
            register: () => Promise.resolve(registered),
            refresh: () => Promise.resolve(registered),
          },
        },
      };
    },
  });

  const presenter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "local",
      operations: [
        "permission.read",
        "permission.request",
        "settings.open",
        "display",
        "background",
      ],
      resources: [],
      actions: { foreground: true, background: true, text: false },
    },
    acquire: (context) => {
      subscribe("local", context);

      return {
        ready: Promise.resolve(undefined),
        background: () => Promise.resolve(undefined),
        ports: {
          permissions: {
            read: () => Promise.resolve(granted),
            request: () => Promise.resolve(granted),
            settings: () => Promise.resolve(undefined),
          },
          display: (request) =>
            Promise.resolve({ status: "accepted", value: request.ref }),
        },
      };
    },
  });

  return {
    adapter: combine({ transport, presenter }),
    emit: () => {
      for (const listener of [...listeners]) {
        listener();
      }

      return undefined;
    },
    listeners: () => listeners.size,
  };
};

testNotificationAdapter("combine", conformance);

test("a presenter that owns the badge supplies the badge port", () => {
  const badge = {
    read: vi.fn(() => Promise.resolve(2)),
    set: vi.fn((): Promise<NativeResult<undefined>> =>
      Promise.resolve({ status: "accepted", value: undefined }),
    ),
  };

  const { ports } = connect(
    combine({
      transport: fake({ id: "push", operations: ["push.register"] }).adapter,
      presenter: fake({
        id: "local",
        operations: ["display", "badge.read", "badge.set"],
        ports: { badge },
      }).adapter,
    }),
  );

  expect(ports.badge).toBe(badge);
});
