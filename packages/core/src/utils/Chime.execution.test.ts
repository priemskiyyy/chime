import { createMockAdapter } from "src/mock/createMockAdapter";
import type { AppStateLike } from "src/types/AppStateLike";
import type { ExecutionContext } from "src/types/ExecutionContext";
import type { ObservableValue } from "src/types/ObservableValue";
import type { PermissionState } from "src/types/PermissionState";
import { appState } from "src/utils/appState";
import { Chime } from "src/utils/Chime";
import {
  createRejectable,
  flushMicrotasks,
  observation,
  press,
} from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { noop } from "src/utils/common/noop";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

afterEach(() => vi.useRealTimers());

const active: ExecutionContext = {
  runtime: "application",
  visibility: "active",
};

const authorized: PermissionState = {
  authorization: "authorized",
  canAsk: "no",
  settings: { alert: "enabled", sound: "enabled", badge: "enabled" },
};

const denied: PermissionState = {
  authorization: "denied",
  canAsk: "no",
  settings: { alert: "disabled", sound: "disabled", badge: "disabled" },
};

const createFakeAppState = (initial: string) => {
  const listeners = new Set<(state: string) => void>();
  let current = initial;

  const sdk: AppStateLike = {
    get currentState() {
      return current;
    },
    addEventListener: (_type, listener) => {
      listeners.add(listener);

      return {
        remove: () => {
          listeners.delete(listener);
        },
      };
    },
  };

  return {
    sdk,
    change: (state: string) => {
      current = state;

      for (const listener of [...listeners]) {
        listener(state);
      }
    },
  };
};

const createExecution = (initial: ExecutionContext) => {
  let current = initial;
  const listeners = new Set<() => void>();

  const observable: ObservableValue<ExecutionContext> = {
    get: () => current,
    subscribe: (listener) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  };

  return {
    observable,
    listeners,
    set: (next: ExecutionContext) => {
      current = next;

      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
};

test("the execution observable is followed from start until disposal, and not before", async () => {
  const mock = createMockAdapter();
  const execution = createExecution({ ...active, visibility: "inactive" });

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  const handled: string[] = [];

  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.type);
    },
    { ready: true },
  );
  expect(execution.listeners.size).toBe(0);

  await client.start();

  expect(execution.listeners.size).toBe(1);
  mock.interaction(press());
  await flushMicrotasks();

  expect(handled).toEqual([]);
  expect(client.interactions.get()).toHaveLength(1);

  execution.set(active);
  await flushMicrotasks();

  expect(handled).toEqual(["message"]);

  execution.set({ ...active, visibility: "background" });
  mock.interaction(press({ occurrence: { id: "two", confidence: "native" } }));
  await flushMicrotasks();

  expect(handled).toEqual(["message"]);
  expect(client.interactions.get()).toHaveLength(1);

  client.dispose();

  expect(execution.listeners.size).toBe(0);
});

test("an execution context that is already active when the runtime starts is taken as it is", async () => {
  const mock = createMockAdapter();
  const execution = createExecution(active);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  const handled: string[] = [];

  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.type);
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(handled).toEqual(["message"]);
  client.dispose();
});

test("a registered, ready consumer receives a press when no execution is supplied", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const handled: string[] = [];

  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.type);
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(handled).toEqual(["message"]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("appState holds a press while the app is behind and dispatches it when the app is active", async () => {
  const fake = createFakeAppState("background");
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: appState({ sdk: fake.sdk }),
  });

  const handled: string[] = [];

  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.type);
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(handled).toEqual([]);
  expect(client.interactions.get()).toHaveLength(1);

  fake.change("inactive");
  await flushMicrotasks();

  expect(handled).toEqual([]);

  fake.change("active");
  await flushMicrotasks();

  expect(handled).toEqual(["message"]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("a headless runtime holds a press until the runtime stops being headless", async () => {
  const mock = createMockAdapter();

  const execution = createExecution({
    runtime: "headless",
    visibility: "unknown",
  });

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  const handled: string[] = [];

  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.type);
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(handled).toEqual([]);
  expect(client.interactions.get()).toHaveLength(1);

  execution.set({ runtime: "application", visibility: "unknown" });
  await flushMicrotasks();

  expect(handled).toEqual(["message"]);
  client.dispose();
});

test("a consumer that is not ready holds a press whatever the execution reads", async () => {
  const mock = createMockAdapter();
  const execution = createExecution(active);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  const handled: string[] = [];

  const consumer = client.interactions.consume(
    (interaction) => {
      handled.push(interaction.type);
    },
    { ready: false },
  );

  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(handled).toEqual([]);
  expect(client.interactions.get()).toHaveLength(1);

  consumer.update({ ready: true });
  await flushMicrotasks();

  expect(handled).toEqual(["message"]);
  client.dispose();
});

test("only a known headless runtime, inactive or background app holds the queue, and unknown dispatches", async () => {
  const mock = createMockAdapter();
  const execution = createExecution(active);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  const handled: string[] = [];

  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.type);
    },
    { ready: true },
  );
  await client.start();

  const contexts: [ExecutionContext, boolean][] = [
    [{ runtime: "headless", visibility: "active" }, false],
    [{ runtime: "headless", visibility: "unknown" }, false],
    [{ runtime: "application", visibility: "inactive" }, false],
    [{ runtime: "application", visibility: "background" }, false],
    [{ runtime: "unknown", visibility: "background" }, false],
    [{ runtime: "unknown", visibility: "unknown" }, true],
    [{ runtime: "application", visibility: "unknown" }, true],
    [{ runtime: "unknown", visibility: "active" }, true],
    [{ runtime: "application", visibility: "active" }, true],
  ];

  for (const [index, [context, dispatches]] of contexts.entries()) {
    execution.set(context);
    mock.interaction(
      press({ occurrence: { id: `press-${index}`, confidence: "native" } }),
    );
    await flushMicrotasks();

    expect(client.interactions.get(), JSON.stringify(context)).toHaveLength(
      dispatches ? 0 : 1,
    );

    execution.set({ runtime: "application", visibility: "active" });
    await flushMicrotasks();
  }

  expect(handled).toHaveLength(contexts.length);
  client.dispose();
});

test("received events and the foreground policy carry the execution the Chime observes, unknown when none is", async () => {
  const mock = createMockAdapter({ schema });
  const execution = createExecution(active);
  const policy: ExecutionContext[] = [];
  const events: ExecutionContext[] = [];

  const unobserved = new Chime({ adapter: mock.adapter, schema });

  unobserved.events.on("received", (event) => {
    events.push(event.execution);
  });
  await unobserved.start();
  mock.receive({ type: "message", data: { conversation: { id: "c1" } } });
  unobserved.dispose();

  const observed = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
    foreground: (_notification, context) => {
      policy.push(context.execution);

      return { action: "delegate" };
    },
  });

  observed.events.on("received", (event) => {
    events.push(event.execution);
  });
  await observed.start();
  mock.receive({ type: "message", data: { conversation: { id: "c1" } } });
  execution.set({ ...active, visibility: "background" });
  mock.receive({ type: "message", data: { conversation: { id: "c2" } } });
  observed.dispose();

  expect(events).toEqual([
    { runtime: "unknown", visibility: "unknown" },
    active,
    { ...active, visibility: "background" },
  ]);
  expect(policy).toEqual([active, { ...active, visibility: "background" }]);
});

test("a background delivery reads as headless whatever the application observes", async () => {
  const mock = createMockAdapter();
  const execution = createExecution(active);
  const policy: ExecutionContext[] = [];
  const events: ExecutionContext[] = [];

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
    foreground: (_notification, context) => {
      policy.push(context.execution);

      return { action: "delegate" };
    },
  });

  client.events.on("received", (event) => {
    events.push(event.execution);
  });
  await client.registerBackgroundHandler(() => undefined);
  await mock.background(observation());

  expect(events).toEqual([{ runtime: "headless", visibility: "unknown" }]);
  expect(policy).toEqual([]);
  client.dispose();
});

test("an unsubscribe that throws is reported and does not stop disposal", async () => {
  const mock = createMockAdapter();

  const execution: ObservableValue<ExecutionContext> = {
    get: () => active,
    subscribe: () => () => {
      throw new Error("secret");
    },
  };

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution,
    diagnostics: { history: 10 },
  });

  await client.start();
  client.dispose();

  expect(client.diagnostics.get().history.map((entry) => entry.code)).toContain(
    "execution.cleanup-failed",
  );
  expect(mock.calls.dispose).toBe(1);
  expect(client.status.get().state).toBe("disposed");
});

test("a status observer that disposes the runtime while it starts leaves nothing acquired, subscribed or consumed", async () => {
  const mock = createMockAdapter();
  const execution = createExecution(active);
  const initial = vi.fn(() => Promise.resolve(press()));

  mock.controls.initial = initial;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  client.status.subscribe(() => {
    if (client.status.get().state === "starting") {
      client.dispose();
    }
  });

  expect(await client.start()).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED", operation: "start" },
  });
  await flushMicrotasks();

  expect(mock.calls).toMatchObject({ acquire: 0, dispose: 0 });
  expect(initial).not.toHaveBeenCalled();
  expect(execution.listeners.size).toBe(0);
  expect(client.interactions.get()).toEqual([]);

  const next = new Chime({ adapter: mock.adapter, schema });

  expect(await next.start()).toEqual({ status: "active" });
  next.dispose();
});

const startHandling = async (initial: ExecutionContext = active) => {
  const mock = createMockAdapter();
  const execution = createExecution(initial);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  const gate = createDeferred<void>();
  const signals: AbortSignal[] = [];
  const handled: string[] = [];

  client.interactions.consume(
    async (interaction, { signal }) => {
      signals.push(signal);
      handled.push(interaction.interaction.id);
      await gate.promise;
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  return { mock, execution, client, gate, signals, handled };
};

test("a handler running while the app turns inactive and back completes, and its record is removed", async () => {
  const { execution, client, gate, signals } = await startHandling();

  expect(client.interactions.get()[0]?.state).toBe("handling");
  execution.set({ ...active, visibility: "inactive" });
  execution.set(active);

  expect(signals[0]?.aborted).toBe(false);
  expect(client.interactions.get()[0]?.state).toBe("handling");
  gate.resolve();
  await flushMicrotasks();

  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("a handler that finishes while the app is inactive removes its record, and the next press waits for the app", async () => {
  const { mock, execution, client, gate, handled } = await startHandling();

  execution.set({ ...active, visibility: "inactive" });
  mock.interaction(press({ occurrence: { id: "two", confidence: "native" } }));
  await flushMicrotasks();
  gate.resolve();
  await flushMicrotasks();

  expect(client.interactions.get().map(({ state }) => state)).toEqual([
    "pending",
  ]);
  expect(handled).toHaveLength(1);

  execution.set(active);
  await flushMicrotasks();

  expect(handled).toHaveLength(2);
  client.dispose();
});

test("a handler running when the app goes to the background is abandoned as uncertain", async () => {
  const { execution, client, gate, signals } = await startHandling();

  execution.set({ ...active, visibility: "background" });

  expect(signals[0]?.aborted).toBe(true);
  expect(client.interactions.get()).toMatchObject([
    { state: "uncertain", reason: "OUTCOME_UNKNOWN" },
  ]);
  gate.resolve();
  await flushMicrotasks();

  expect(client.interactions.get()).toMatchObject([{ state: "uncertain" }]);
  client.dispose();
});

test("a handler running when the app goes inactive and then to the background is abandoned as uncertain", async () => {
  const { execution, client, signals } = await startHandling();

  execution.set({ ...active, visibility: "inactive" });
  expect(signals[0]?.aborted).toBe(false);
  execution.set({ ...active, visibility: "background" });

  expect(signals[0]?.aborted).toBe(true);
  expect(client.interactions.get()).toMatchObject([{ state: "uncertain" }]);
  client.dispose();
});

test("a handler running when the runtime turns headless is abandoned as uncertain", async () => {
  const { execution, client, signals } = await startHandling();

  execution.set({ runtime: "headless", visibility: "active" });

  expect(signals[0]?.aborted).toBe(true);
  expect(client.interactions.get()).toMatchObject([{ state: "uncertain" }]);
  client.dispose();
});

test("a handler still running past its timeout while the app is inactive ends uncertain", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const execution = createExecution(active);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
    interactions: { timeout: 50 },
  });

  client.interactions.consume(() => new Promise(() => undefined), {
    ready: true,
  });
  await client.start();
  mock.interaction(press());
  await vi.advanceTimersByTimeAsync(0);
  execution.set({ ...active, visibility: "inactive" });
  await vi.advanceTimersByTimeAsync(50);

  expect(client.interactions.get()).toMatchObject([{ state: "uncertain" }]);
  client.dispose();
});

const startObserving = async (initial: ExecutionContext) => {
  const mock = createMockAdapter();
  const execution = createExecution(initial);
  const read = vi.fn(mock.controls.permission);

  mock.controls.permission = read;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  await client.start();
  await flushMicrotasks();
  read.mockClear();

  return { mock, execution, client, read };
};

test("the permission is read again when the app returns to the front, and the snapshot follows the world", async () => {
  const { mock, execution, client, read } = await startObserving(active);

  execution.set({ ...active, visibility: "background" });
  mock.permission.set("denied");
  await flushMicrotasks();

  expect(read).not.toHaveBeenCalled();
  expect(client.permissions.get().authorization).toBe("authorized");

  execution.set(active);
  await flushMicrotasks();

  expect(read).toHaveBeenCalledOnce();
  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "denied",
    refreshing: false,
  });
  client.dispose();
});

test("an app that was inactive reads the permission again when it is active", async () => {
  const { execution, read, client } = await startObserving({
    ...active,
    visibility: "inactive",
  });

  execution.set(active);
  await flushMicrotasks();

  expect(read).toHaveBeenCalledOnce();
  client.dispose();
});

test("an app that is active again after the background and an inactive pause reads the permission once", async () => {
  const { execution, read, client } = await startObserving(active);

  execution.set({ ...active, visibility: "background" });
  execution.set({ ...active, visibility: "inactive" });
  execution.set(active);
  await flushMicrotasks();

  expect(read).toHaveBeenCalledOnce();
  client.dispose();
});

test("an app that returns reads anew although an older read is open, and the late answer of that one changes nothing", async () => {
  const { mock, execution, client, read } = await startObserving(active);
  const older = createDeferred<PermissionState>();

  read.mockImplementationOnce(() => older.promise);

  const asked = client.permissions.refresh();

  execution.set({ ...active, visibility: "background" });
  mock.permission.set("denied");
  execution.set(active);

  expect(read).toHaveBeenCalledTimes(2);
  expect((await asked).authorization).toBe("denied");

  older.resolve(authorized);
  await flushMicrotasks();

  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "denied",
    refreshing: false,
  });
  client.dispose();
});

test("an older read that answers before the one of the return is not shown, and counts only when that one fails", async () => {
  const { execution, client, read } = await startObserving(active);
  const older = createDeferred<PermissionState>();
  const newer = createRejectable<PermissionState>();

  read.mockImplementationOnce(() => older.promise);
  read.mockImplementationOnce(() => newer.promise);
  client.permissions.refresh().catch(noop);
  execution.set({ ...active, visibility: "background" });
  execution.set(active);
  older.resolve(denied);
  await flushMicrotasks();

  expect(client.permissions.get()).toMatchObject({
    authorization: "authorized",
    refreshing: true,
  });

  newer.reject(new Error("no answer"));
  await flushMicrotasks();

  expect(client.permissions.get()).toMatchObject({
    status: "error",
    authorization: "denied",
    refreshing: false,
  });
  client.dispose();
});

test("a command that waits for the older read is judged by the one of the return", async () => {
  const { mock, execution, client, read } = await startObserving(active);

  read.mockImplementationOnce(() => new Promise(() => {}));

  const shown = client.display({
    id: "reminder",
    type: "message",
    data: { conversation: { id: "a" } },
    content: { title: "New message" },
  });

  await flushMicrotasks();
  expect(read).toHaveBeenCalledOnce();
  execution.set({ ...active, visibility: "background" });
  mock.permission.set("denied");
  execution.set(active);

  expect(await shown).toMatchObject({
    status: "failed",
    error: { code: "PERMISSION_REQUIRED" },
  });
  client.dispose();
});

test("a command whose read the return and then a prompt replaced is not refused by the denial from before both", async () => {
  const { mock, execution, client, read } = await startObserving(active);

  mock.permission.set("denied");
  await client.permissions.refresh();
  read.mockImplementation((options) => {
    if (options !== undefined) {
      return Promise.resolve(authorized);
    }

    return new Promise(() => {});
  });

  const shown = client.display({
    id: "reminder",
    type: "message",
    data: { conversation: { id: "a" } },
    content: { title: "New message" },
  });

  await flushMicrotasks();
  execution.set({ ...active, visibility: "inactive" });
  execution.set(active);
  await flushMicrotasks();
  await client.permissions.request();

  expect(await shown).toMatchObject({ status: "submitted" });
  client.dispose();
});

test("an app that returns while the prompt is open reads nothing beside it", async () => {
  const { execution, client, read } = await startObserving(active);
  const answer = createDeferred<PermissionState>();

  read.mockImplementationOnce(() => answer.promise);

  const asked = client.permissions.request();

  execution.set({ ...active, visibility: "inactive" });
  execution.set(active);
  await flushMicrotasks();

  expect(read).toHaveBeenCalledOnce();

  answer.resolve(denied);

  expect((await asked).authorization).toBe("denied");
  client.dispose();
});

test("an app that stays active, or whose visibility was unknown, reads nothing", async () => {
  const { execution, read, client } = await startObserving({
    runtime: "application",
    visibility: "unknown",
  });

  execution.set(active);
  execution.set({ ...active });
  execution.set({ runtime: "unknown", visibility: "active" });
  await flushMicrotasks();

  expect(read).not.toHaveBeenCalled();
  client.dispose();
});

test("a Chime that has not started reads nothing when the app returns to the front", async () => {
  const mock = createMockAdapter();
  const execution = createExecution({ ...active, visibility: "background" });
  const read = vi.fn(mock.controls.permission);

  mock.controls.permission = read;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  await client.registerBackgroundHandler(() => undefined);
  execution.set(active);
  await flushMicrotasks();

  expect(execution.listeners.size).toBe(1);
  expect(read).not.toHaveBeenCalled();
  expect(client.permissions.get().status).toBe("uninitialized");
  client.dispose();
});

test("a disposed Chime reads nothing when the app returns to the front", async () => {
  const { execution, read, client } = await startObserving({
    ...active,
    visibility: "background",
  });

  client.dispose();
  execution.set(active);
  await flushMicrotasks();

  expect(read).not.toHaveBeenCalled();
});

test("a read that fails when the app returns to the front is contained and recorded on the snapshot", async () => {
  const { execution, read, client } = await startObserving({
    ...active,
    visibility: "background",
  });

  read.mockImplementation(() => Promise.reject(new Error("secret token")));
  execution.set(active);
  await flushMicrotasks();

  expect(read).toHaveBeenCalledOnce();
  expect(client.permissions.get()).toMatchObject({
    status: "error",
    authorization: "authorized",
    error: { code: "NATIVE_REJECTION" },
  });
  client.dispose();
});

test("an app that returns to the front while the Chime is still starting adds no read of its own", async () => {
  const mock = createMockAdapter();
  const ready = createDeferred<void>();
  const execution = createExecution({ ...active, visibility: "background" });
  const read = vi.fn(mock.controls.permission);

  mock.controls.permission = read;
  mock.controls.ready = () => ready.promise;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: execution.observable,
  });

  const starting = client.start();

  await flushMicrotasks();
  execution.set(active);
  await flushMicrotasks();
  execution.set({ ...active, visibility: "background" });
  execution.set(active);
  await flushMicrotasks();
  expect(read).not.toHaveBeenCalled();
  ready.resolve();
  await starting;
  await flushMicrotasks();

  expect(read).toHaveBeenCalledOnce();
  client.dispose();
});
