import { createMockAdapter } from "src/mock/createMockAdapter";
import type { NativeInteraction } from "src/types/NativeInteraction";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, press } from "src/utils/Chime.fixture";
import { ChimeError } from "src/utils/ChimeError";
import { createDeferred } from "src/utils/common/createDeferred";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

afterEach(() => vi.useRealTimers());

const createAdapter = (acquire: () => never) =>
  createNotificationAdapter({
    native: {},
    descriptor: {
      id: "fragile",
      operations: [],
      resources: [{ key: acquire, name: "notifications" }],
      actions: { foreground: true, background: false, text: false },
    },
    acquire,
  });

test("an adapter that throws while attaching fails startup without its message, and frees its claim", async () => {
  const acquire = (): never => {
    throw new Error("secret token");
  };

  const client = new Chime({
    adapter: createAdapter(acquire),
    schema,
    diagnostics: { history: 5 },
  });

  const report = await client.start();

  expect(report).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "start" },
  });
  expect(JSON.stringify(report)).not.toContain("secret");
  expect(client.status.get()).toMatchObject({
    state: "failed",
    error: { code: "NATIVE_REJECTION" },
  });

  const second = new Chime({ adapter: createAdapter(acquire), schema });

  expect(await second.start()).toMatchObject({ error: { operation: "start" } });
  client.dispose();
  second.dispose();
});

test("a ChimeError from the adapter keeps its code", async () => {
  const refusal = new ChimeError({
    code: "INVALID_CONFIGURATION",
    operation: "adapter.setup",
    message: "The SDK handle is missing its messaging module.",
  });

  const client = new Chime({
    adapter: createAdapter(() => {
      throw refusal;
    }),
    schema,
  });

  expect(await client.start()).toEqual({ status: "failed", error: refusal });
  client.dispose();
});

test("a rejected readiness fails startup as a native rejection and may be retried", async () => {
  const mock = createMockAdapter();

  mock.controls.ready = () => Promise.reject(new Error("secret token"));

  const client = new Chime({ adapter: mock.adapter, schema });
  const report = await client.start();

  expect(report).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "start" },
  });
  expect(JSON.stringify(report)).not.toContain("secret");
  expect(mock.calls.dispose).toBe(1);

  mock.controls.ready = () => Promise.resolve();

  expect(await client.start()).toEqual({ status: "active" });
  expect(client.status.get().state).toBe("active");
  client.dispose();
});

test("a rejected readiness is recorded as a readiness failure, not as a cleanup failure", async () => {
  const mock = createMockAdapter();

  mock.controls.ready = () => Promise.reject(new Error("secret token"));

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 5 },
  });

  await client.start();

  const codes = client.diagnostics.get().history.map((entry) => entry.code);

  expect(codes).toContain("adapter.ready-failed");
  expect(codes).not.toContain("adapter.cleanup-failed");
  expect(JSON.stringify(client.diagnostics.get())).not.toContain("secret");
  client.dispose();
});

test("a start made by whoever hears that the failed one left something behind keeps its own status", async () => {
  const ready = createDeferred<undefined>();
  let count = 0;

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "fragile",
      operations: ["push.refresh"],
      resources: [],
      actions: { foreground: true, background: false, text: false },
    },
    acquire: (context) => {
      count += 1;

      if (count > 1) {
        return { ports: {}, ready: ready.promise };
      }

      context.cleanup(() => {
        throw new Error("cleanup");
      });

      return { ports: {}, ready: Promise.reject(new Error("ready")) };
    },
  });

  const client = new Chime({ adapter, schema });
  const again: ReturnType<typeof client.start>[] = [];

  client.diagnostics.on(({ code }) => {
    if (code === "adapter.cleanup-failed") {
      again.push(client.start());
    }
  });

  expect((await client.start()).status).toBe("failed");
  expect(client.status.get()).toEqual({ state: "starting", error: null });

  ready.resolve(undefined);

  expect(await Promise.all(again)).toEqual([{ status: "active" }]);
  expect(client.status.get()).toEqual({ state: "active", error: null });
  client.dispose();
});

test("readiness that never arrives times out as not started", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();

  mock.controls.ready = () => new Promise<void>(() => {});

  const client = new Chime({ adapter: mock.adapter, schema });
  const pending = client.start();

  await vi.advanceTimersByTimeAsync(10_000);

  expect(await pending).toMatchObject({
    status: "failed",
    error: { code: "TIMEOUT", outcome: "not-started" },
  });
  expect(client.status.get().state).toBe("failed");
  client.dispose();
});

test("disposal while readiness is pending resolves startup as disposed", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<void>();

  mock.controls.ready = () => held.promise;

  const client = new Chime({ adapter: mock.adapter, schema });
  const pending = client.start();

  client.dispose();
  held.resolve();

  expect(await pending).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(client.status.get().state).toBe("disposed");
});

test("the press that launched the app is read once, and a failed read leaves only a code", async () => {
  const mock = createMockAdapter();

  const read = vi.fn((): Promise<NativeInteraction | null> =>
    Promise.resolve(press()),
  );

  const heard: string[] = [];

  mock.controls.initial = read;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 5 },
  });

  client.events.on("interaction", ({ interaction }) => {
    heard.push(interaction.kind);
  });
  await client.start();
  await flushMicrotasks();

  expect(heard).toEqual(["press"]);
  client.dispose();

  const failing = createMockAdapter();

  failing.controls.initial = () => Promise.reject(new Error("secret token"));

  const other = new Chime({
    adapter: failing.adapter,
    schema,
    diagnostics: { history: 5 },
  });

  expect(await other.start()).toEqual({ status: "active" });
  await flushMicrotasks();

  expect(other.diagnostics.get().history.map((entry) => entry.code)).toContain(
    "initial.failed",
  );
  expect(JSON.stringify(other.diagnostics.get())).not.toContain("secret");
  other.dispose();
});

test("a background handler cannot be registered once the runtime is disposed", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  client.dispose();

  expect(await client.registerBackgroundHandler(() => {})).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED", operation: "background.register" },
  });
  expect(mock.calls.acquire).toBe(0);
});

test("a background registration that fails frees the handler for another, and says why without native text", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  mock.controls.ready = () => Promise.reject(new Error("secret token"));

  const failed = await client.registerBackgroundHandler(() => {});

  expect(failed).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "background.register" },
  });
  expect(JSON.stringify(failed)).not.toContain("secret");

  mock.controls.ready = () => Promise.resolve();

  expect(await client.registerBackgroundHandler(() => {})).toEqual({
    status: "registered",
  });
  client.dispose();
});

test("an adapter that fails to attach for a background handler fails the registration", async () => {
  const client = new Chime({
    adapter: createNotificationAdapter({
      native: {},
      descriptor: {
        id: "fragile",
        operations: ["background"],
        resources: [],
        actions: { foreground: true, background: true, text: false },
      },
      acquire: () => {
        throw new Error("secret token");
      },
    }),
    schema,
  });

  const failed = await client.registerBackgroundHandler(() => {});

  expect(failed).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "background.register" },
  });
  expect(JSON.stringify(failed)).not.toContain("secret");
  client.dispose();
});
