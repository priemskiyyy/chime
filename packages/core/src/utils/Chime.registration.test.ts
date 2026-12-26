import { expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { MockAdapter } from "src/types/MockAdapter";
import { Chime } from "src/utils/Chime";
import { createRejectable, flushMicrotasks } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";

const schema = { message: z.string() };

type Registration = Awaited<
  ReturnType<MockAdapter["controls"]["registration"]>
>;

const state = (value: string): Registration => ({
  endpoints: [{ provider: "mock", kind: "mock-token", value }],
  freshness: "current",
  subscription: "opted-in",
});

test("before start nothing is registered, and the answer is a failure that changes no snapshot", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const before = client.push.get();

  expect(await client.push.register()).toMatchObject({
    status: "error",
    freshness: "stale",
    error: { code: "RUNTIME_NOT_STARTED" },
  });
  expect(await client.push.refresh()).toMatchObject({
    error: { code: "RUNTIME_NOT_STARTED" },
  });
  expect(mock.calls.registration).toBe(0);
  expect(client.push.get()).toBe(before);
  client.dispose();
});

test("register and refresh are separate requests, each shared while pending, and the newer one wins", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => 7 });
  const changes: string[] = [];

  client.events.on("registrationChanged", (snapshot) => {
    changes.push(snapshot.endpoints.map((endpoint) => endpoint.value).join());
  });
  await client.start();

  const register = client.push.register();
  const refresh = client.push.refresh();

  expect(client.push.register()).toBe(register);
  expect(client.push.refresh()).toBe(refresh);
  expect(register).not.toBe(refresh);

  await Promise.all([register, refresh]);

  expect(mock.calls.registration).toBe(1);
  expect(changes).toEqual(["test-token"]);
  expect(client.push.get()).toMatchObject({
    status: "ready",
    freshness: "current",
    subscription: "not-applicable",
    refreshing: false,
    checked: { at: 7 },
    error: null,
  });

  const again = client.push.refresh();

  expect(again).not.toBe(refresh);
  await again;
  client.dispose();
});

test("a rejected registration keeps the known endpoints, marks them stale and leaks nothing", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await client.push.register();
  mock.controls.registration = () => Promise.reject(new Error("secret token"));

  const failed = await client.push.refresh();

  expect(failed).toMatchObject({
    status: "error",
    freshness: "stale",
    refreshing: false,
    error: {
      code: "NATIVE_REJECTION",
      operation: "push.refresh",
      outcome: "unknown",
    },
  });
  expect(failed.endpoints[0]?.value).toBe("test-token");
  expect(JSON.stringify(failed.error)).not.toContain("secret");

  mock.controls.registration = () => Promise.resolve(state("fresh"));

  expect(await client.push.register()).toMatchObject({
    status: "ready",
    error: null,
  });
  expect(client.push.get().endpoints[0]?.value).toBe("fresh");
  client.dispose();
});

test("an adapter without push registration is unsupported from the start", async () => {
  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "local-only",
      operations: [],
      resources: [],
      actions: { foreground: true, background: false, text: false },
    },
    acquire: () => ({ ports: {}, ready: Promise.resolve() }),
  });

  const client = new Chime({ adapter, schema });

  expect(client.push.get().status).toBe("unsupported");
  await client.start();

  expect(await client.push.register()).toMatchObject({
    status: "unsupported",
    freshness: "stale",
    error: { code: "UNSUPPORTED_OPERATION", operation: "push.register" },
  });
  expect(await client.push.refresh()).toMatchObject({
    status: "unsupported",
    error: { operation: "push.refresh" },
  });
  client.dispose();
});

test("a rotation outranks a request that was already in flight", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<Registration>();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  mock.controls.registration = () => held.promise;

  const pending = client.push.refresh();

  mock.rotate(state("rotated"));
  held.resolve(state("stale"));
  await pending;

  expect(client.push.get().endpoints[0]?.value).toBe("rotated");
  expect(client.push.get().refreshing).toBe(false);
  client.dispose();
});

test("a subscriber that disposes the runtime on the first notification prevents the native request", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  const register = vi.fn(() => Promise.resolve(state("never")));

  mock.controls.registration = register;
  client.push.subscribe(() => {
    client.dispose();
  });

  const snapshot = await client.push.register();

  expect(register).not.toHaveBeenCalled();
  expect(snapshot.endpoints).toEqual([]);
  expect(client.status.get().state).toBe("disposed");
});

test("a registration that settles after disposal changes nothing", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<Registration>();
  const client = new Chime({ adapter: mock.adapter, schema });
  const changes: number[] = [];

  client.events.on("registrationChanged", () => {
    changes.push(1);
  });
  await client.start();
  mock.controls.registration = () => held.promise;

  const pending = client.push.register();

  client.dispose();
  held.resolve(state("late-secret"));
  await pending;
  await flushMicrotasks();

  expect(client.push.get().endpoints).toEqual([]);
  expect(changes).toEqual([]);
});

test("registrationChanged fires only when the endpoint set, freshness or subscription differs", async () => {
  let time = 1;

  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => time });
  const changes: string[] = [];

  client.events.on("registrationChanged", (snapshot) => {
    changes.push(
      [
        snapshot.endpoints.map((endpoint) => endpoint.value).join("+"),
        snapshot.freshness,
        snapshot.subscription,
      ].join(" "),
    );
  });
  await client.start();

  const two = (first: string, second: string): Registration => ({
    ...state(first),
    endpoints: [first, second].map((value) => ({
      provider: "mock",
      kind: "mock-token",
      value,
    })),
  });

  mock.controls.registration = () => Promise.resolve(two("a", "b"));
  await client.push.register();
  time = 2;
  await client.push.refresh();
  mock.controls.registration = () => Promise.resolve(two("b", "a"));
  await client.push.refresh();
  mock.rotate(two("a", "b"));

  expect(changes).toEqual(["a+b current opted-in"]);
  expect(client.push.get().checked).toEqual({ at: 2 });

  mock.controls.registration = () =>
    Promise.resolve({ ...two("a", "b"), subscription: "opted-out" });
  await client.push.refresh();
  mock.controls.registration = () => Promise.resolve(state("c"));
  await client.push.refresh();
  mock.controls.registration = () => Promise.reject(new Error("offline"));
  await client.push.refresh();
  mock.controls.registration = () => Promise.resolve(state("c"));
  await client.push.refresh();

  expect(changes).toEqual([
    "a+b current opted-in",
    "a+b current opted-out",
    "c current opted-in",
  ]);
  client.dispose();
});

test("an older register is fenced out as soon as a newer refresh starts, even when it settles first", async () => {
  const mock = createMockAdapter();
  const older = createDeferred<Registration>();
  const newer = createDeferred<Registration>();
  const answers = [older.promise, newer.promise];
  const changes: string[] = [];
  const client = new Chime({ adapter: mock.adapter, schema });

  client.events.on("registrationChanged", (snapshot) => {
    changes.push(snapshot.endpoints.map((endpoint) => endpoint.value).join());
  });
  await client.start();
  mock.controls.registration = () => answers.shift() ?? older.promise;

  const register = client.push.register();
  const refresh = client.push.refresh();

  older.resolve(state("older"));
  await register;

  expect(client.push.get().endpoints).toEqual([]);
  expect(client.push.get().refreshing).toBe(true);
  newer.resolve(state("newer"));
  await refresh;

  expect(client.push.get().endpoints[0]?.value).toBe("newer");
  expect(changes).toEqual(["newer"]);
  client.dispose();
});

test("a register that finishes after a newer refresh is fenced out, and the newest operation owns the snapshot", async () => {
  const mock = createMockAdapter();
  const older = createDeferred<Registration>();
  const newer = createDeferred<Registration>();
  const answers = [older.promise, newer.promise];
  const changes: string[] = [];
  const client = new Chime({ adapter: mock.adapter, schema });

  client.events.on("registrationChanged", (snapshot) => {
    changes.push(snapshot.endpoints.map((endpoint) => endpoint.value).join());
  });
  await client.start();
  mock.controls.registration = () => answers.shift() ?? older.promise;

  const register = client.push.register();
  const refresh = client.push.refresh();

  newer.resolve(state("newer"));
  await refresh;
  older.resolve(state("older"));

  expect((await register).endpoints[0]?.value).toBe("newer");
  expect(client.push.get().endpoints[0]?.value).toBe("newer");
  expect(changes).toEqual(["newer"]);
  client.dispose();
});

test("a newer refresh that fails does not discard an older register that succeeds after it", async () => {
  const mock = createMockAdapter();
  const older = createDeferred<Registration>();
  const changes: string[] = [];
  const client = new Chime({ adapter: mock.adapter, schema });
  let calls = 0;

  client.events.on("registrationChanged", (snapshot) => {
    changes.push(snapshot.endpoints.map((endpoint) => endpoint.value).join());
  });
  await client.start();

  mock.controls.registration = () => {
    calls += 1;

    if (calls === 1) {
      return older.promise;
    }

    return Promise.reject(new Error("offline"));
  };

  const register = client.push.register();

  expect(await client.push.refresh()).toMatchObject({
    status: "error",
    endpoints: [],
  });
  older.resolve(state("token"));
  await register;

  expect(client.push.get()).toMatchObject({
    status: "ready",
    freshness: "current",
    refreshing: false,
    error: null,
  });
  expect(client.push.get().endpoints[0]?.value).toBe("token");
  expect(changes).toEqual(["token"]);
  client.dispose();
});

test("an older register that succeeds while a newer refresh is in flight is kept when that refresh then fails", async () => {
  const mock = createMockAdapter();
  const older = createDeferred<Registration>();
  const newer = createRejectable<Registration>();
  const answers = [older.promise, newer.promise];
  const changes: string[] = [];
  const client = new Chime({ adapter: mock.adapter, schema });

  client.events.on("registrationChanged", (snapshot) => {
    changes.push(snapshot.endpoints.map((endpoint) => endpoint.value).join());
  });
  await client.start();
  mock.controls.registration = () => answers.shift() ?? older.promise;

  const register = client.push.register();
  const refresh = client.push.refresh();

  older.resolve(state("token"));
  await register;

  expect(client.push.get().endpoints).toEqual([]);
  expect(client.push.get().refreshing).toBe(true);
  newer.reject(new Error("offline"));
  await refresh;

  expect(client.push.get()).toMatchObject({
    status: "error",
    freshness: "stale",
    refreshing: false,
    error: { code: "NATIVE_REJECTION", operation: "push.refresh" },
  });
  expect(client.push.get().endpoints[0]?.value).toBe("token");
  expect(changes).toEqual(["token"]);
  client.dispose();
});

test("an older register parked behind a newer refresh is dropped when that refresh succeeds", async () => {
  const mock = createMockAdapter();
  const older = createDeferred<Registration>();
  const newer = createDeferred<Registration>();
  const answers = [older.promise, newer.promise];
  const changes: string[] = [];
  const client = new Chime({ adapter: mock.adapter, schema });

  client.events.on("registrationChanged", (snapshot) => {
    changes.push(snapshot.endpoints.map((endpoint) => endpoint.value).join());
  });
  await client.start();
  mock.controls.registration = () => answers.shift() ?? older.promise;

  const register = client.push.register();
  const refresh = client.push.refresh();

  older.resolve(state("older"));
  await register;
  newer.resolve(state("newer"));
  await refresh;

  expect(client.push.get().endpoints[0]?.value).toBe("newer");
  expect(changes).toEqual(["newer"]);
  client.dispose();
});

test("a rotation drops a parked older success", async () => {
  const mock = createMockAdapter();
  const older = createDeferred<Registration>();
  const newer = createRejectable<Registration>();
  const answers = [older.promise, newer.promise];
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  mock.controls.registration = () => answers.shift() ?? older.promise;

  const register = client.push.register();
  const refresh = client.push.refresh();

  older.resolve(state("older"));
  await register;
  mock.rotate(state("rotated"));
  newer.reject(new Error("offline"));
  await refresh;

  expect(client.push.get().endpoints[0]?.value).toBe("rotated");
  expect(client.push.get().status).toBe("ready");
  client.dispose();
});

test("a register or a refresh made after disposal is refused even while an earlier call is still in flight", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<Registration>();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  mock.controls.registration = () => held.promise;

  const register = client.push.register();
  const refresh = client.push.refresh();

  client.dispose();

  expect(await client.push.register()).toMatchObject({
    status: "error",
    error: { code: "DISPOSED" },
  });
  expect(await client.push.refresh()).toMatchObject({
    status: "error",
    error: { code: "DISPOSED" },
  });
  held.resolve(state("late-secret"));
  await Promise.all([register, refresh]);
});
