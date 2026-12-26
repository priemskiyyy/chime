import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { PermissionState } from "src/types/PermissionState";
import { Chime } from "src/utils/Chime";
import {
  createRejectable,
  flushMicrotasks,
  observation,
} from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";

const schema = { message: z.string() };

afterEach(() => vi.useRealTimers());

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

test("before start nothing is asked of the OS, and the answer is a failure that changes no snapshot", async () => {
  const mock = createMockAdapter();
  const read = vi.fn(() => Promise.resolve(authorized));

  mock.controls.permission = read;

  const client = new Chime({ adapter: mock.adapter, schema });
  const before = client.permissions.get();

  expect(before).toMatchObject({
    status: "uninitialized",
    authorization: "unknown",
    canAsk: "unknown",
  });
  expect(await client.permissions.refresh()).toMatchObject({
    status: "error",
    error: { code: "RUNTIME_NOT_STARTED" },
  });
  expect(await client.permissions.request()).toMatchObject({
    status: "error",
    error: { code: "RUNTIME_NOT_STARTED" },
  });
  expect(read).not.toHaveBeenCalled();
  expect(client.permissions.get()).toBe(before);
  client.dispose();
});

test("starting reads the permission once and keeps what it found", async () => {
  const mock = createMockAdapter();
  const read = vi.fn(() => Promise.resolve(authorized));

  mock.controls.permission = read;

  const client = new Chime({ adapter: mock.adapter, schema, now: () => 42 });

  await client.start();
  await flushMicrotasks();

  expect(read).toHaveBeenCalledOnce();
  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "authorized",
    canAsk: "no",
    refreshing: false,
    checked: { at: 42 },
    error: null,
  });
  client.dispose();
});

test("a failed refresh keeps the last known settings and never becomes a denial", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();
  mock.controls.permission = () => Promise.reject(new Error("secret token"));

  const failed = await client.permissions.refresh();

  expect(failed).toMatchObject({
    status: "error",
    authorization: "authorized",
    refreshing: false,
    error: { code: "NATIVE_REJECTION", operation: "permissions" },
  });
  expect(JSON.stringify(failed)).not.toContain("secret");
  expect(client.permissions.get()).toBe(failed);

  mock.controls.permission = () => Promise.resolve(denied);

  expect(await client.permissions.refresh()).toMatchObject({
    status: "ready",
    authorization: "denied",
    error: null,
  });
  client.dispose();
});

test("a failed request leaves the settings alone and the next request starts afresh", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();

  mock.controls.permission = (options) => {
    if (options === undefined) {
      return Promise.resolve(authorized);
    }

    return Promise.reject(new Error("secret"));
  };

  expect(await client.permissions.request()).toMatchObject({
    status: "error",
    error: {
      code: "NATIVE_REJECTION",
      operation: "permissions",
      outcome: "unknown",
    },
  });
  expect(client.permissions.get().authorization).toBe("authorized");

  mock.controls.permission = () => Promise.resolve(denied);

  expect(await client.permissions.request({ sound: false })).toMatchObject({
    status: "ready",
    authorization: "denied",
  });
  client.dispose();
});

test("concurrent refreshes share one native read", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<PermissionState>();
  const read = vi.fn(() => held.promise);

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();
  mock.controls.permission = read;

  const first = client.permissions.refresh();
  const second = client.permissions.refresh();

  expect(first).toBe(second);
  expect(client.permissions.get().refreshing).toBe(true);

  held.resolve(denied);
  await first;

  expect(read).toHaveBeenCalledOnce();
  expect(client.permissions.get()).toMatchObject({
    refreshing: false,
    authorization: "denied",
  });
  client.dispose();
});

test("a subscriber that disposes the runtime on the first notification prevents the native read", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();

  const read = vi.fn(() => Promise.resolve(authorized));

  mock.controls.permission = read;
  client.permissions.subscribe(() => {
    client.dispose();
  });

  const snapshot = await client.permissions.refresh();

  expect(read).not.toHaveBeenCalled();
  expect(snapshot.refreshing).toBe(true);
  expect(client.status.get().state).toBe("disposed");
});

test("a read that settles after disposal answers the last snapshot and changes nothing", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();

  const held = createDeferred<PermissionState>();

  mock.controls.permission = () => held.promise;

  const pending = client.permissions.refresh();

  client.dispose();
  held.resolve(denied);

  expect(await pending).toBe(client.permissions.get());
  expect(client.permissions.get()).toMatchObject({
    authorization: "authorized",
    refreshing: true,
  });
});

test("the system dialog has no deadline, so a slow answer lands and no second prompt fires", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const prompted = createDeferred<PermissionState>();

  mock.controls.permission = (options) => {
    if (options === undefined) {
      return Promise.resolve({ ...denied, authorization: "not-determined" });
    }

    return prompted.promise;
  };

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await vi.advanceTimersByTimeAsync(0);

  const settled = vi.fn();
  const request = client.permissions.request();

  request.then(settled, settled);
  await vi.advanceTimersByTimeAsync(10 * 60_000);

  expect(settled).not.toHaveBeenCalled();
  expect(client.permissions.request()).toBe(request);
  expect(mock.calls.permission).toBe(1);
  expect(client.permissions.get().refreshing).toBe(true);

  prompted.resolve(authorized);

  expect(await request).toMatchObject({
    status: "ready",
    authorization: "authorized",
    refreshing: false,
    error: null,
  });
  client.dispose();
});

test("refresh while the prompt is open answers the current snapshot at once, starts no read, and leaves the prompt to commit its own answer", async () => {
  const mock = createMockAdapter();
  const prompted = createDeferred<PermissionState>();
  const client = new Chime({ adapter: mock.adapter, schema });
  const reads = vi.fn();

  mock.controls.permission = (options) => {
    if (options === undefined) {
      reads();

      return Promise.resolve({
        ...authorized,
        authorization: "not-determined",
      });
    }

    return prompted.promise;
  };

  await client.start();
  await flushMicrotasks();

  const request = client.permissions.request();
  const settled = vi.fn();

  request.then(settled, settled);

  const resumed = await client.permissions.refresh();

  expect(resumed).toBe(client.permissions.get());
  expect(resumed).toMatchObject({
    authorization: "not-determined",
    refreshing: true,
  });
  expect(reads).toHaveBeenCalledOnce();
  expect(mock.calls.permission).toBe(1);
  expect(settled).not.toHaveBeenCalled();

  prompted.resolve(authorized);

  expect(await request).toMatchObject({
    status: "ready",
    authorization: "authorized",
    refreshing: false,
  });
  expect(client.permissions.get().authorization).toBe("authorized");
  client.dispose();
});

test("refresh after the prompt has settled reads again", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();
  await client.permissions.request();
  mock.controls.permission = () => Promise.resolve(denied);

  expect(await client.permissions.refresh()).toMatchObject({
    status: "ready",
    authorization: "denied",
  });
  client.dispose();
});

test("a read that outlives its deadline fails for the caller, still commits when it answers, and yields to a newer read", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const first = createDeferred<PermissionState>();
  const second = createDeferred<PermissionState>();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await vi.advanceTimersByTimeAsync(0);
  mock.controls.permission = () => first.promise;

  const timedOut = client.permissions.refresh();

  await vi.advanceTimersByTimeAsync(10_000);

  expect(await timedOut).toMatchObject({
    status: "error",
    authorization: "authorized",
    error: { code: "TIMEOUT", outcome: "unknown" },
  });
  first.resolve(denied);
  await vi.advanceTimersByTimeAsync(0);

  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "denied",
    refreshing: false,
    error: null,
  });

  const third = createDeferred<PermissionState>();

  mock.controls.permission = () => third.promise;

  const stale = client.permissions.refresh();

  await vi.advanceTimersByTimeAsync(10_000);
  await stale;
  mock.controls.permission = () => second.promise;

  const newer = client.permissions.refresh();

  third.resolve(authorized);
  second.resolve({ ...authorized, authorization: "provisional" });
  await newer;

  expect(client.permissions.get().authorization).toBe("provisional");
  client.dispose();
});

test("every successful refresh stamps the time it read and tells the subscribers", async () => {
  let time = 1;

  const mock = createMockAdapter();
  const read = vi.fn(() => Promise.resolve(authorized));
  const heard: string[] = [];

  mock.controls.permission = read;

  const client = new Chime({ adapter: mock.adapter, schema, now: () => time });

  client.permissions.subscribe(() => {
    heard.push(client.permissions.get().status);
  });
  await client.start();
  await flushMicrotasks();

  expect(read).toHaveBeenCalledOnce();
  expect(client.permissions.get().checked).toEqual({ at: 1 });

  time = 2;
  await client.permissions.refresh();

  expect(client.permissions.get().checked).toEqual({ at: 2 });
  expect(heard).toContain("ready");
  client.dispose();
});

test("a request that fails does not discard the slower read that started before it", async () => {
  const mock = createMockAdapter();
  const read = createDeferred<PermissionState>();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();

  mock.controls.permission = (options) => {
    if (options === undefined) {
      return read.promise;
    }

    return Promise.reject(new Error("prompt failed"));
  };

  const refresh = client.permissions.refresh();

  expect(await client.permissions.request()).toMatchObject({
    status: "error",
    authorization: "authorized",
  });
  read.resolve(denied);
  await refresh;

  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "denied",
    refreshing: false,
    error: null,
  });
  client.dispose();
});

test("a read that answers while a request is pending is kept when that request then fails", async () => {
  const mock = createMockAdapter();
  const read = createDeferred<PermissionState>();
  const prompt = createRejectable<PermissionState>();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();

  mock.controls.permission = (options) => {
    if (options === undefined) {
      return read.promise;
    }

    return prompt.promise;
  };

  const refresh = client.permissions.refresh();
  const request = client.permissions.request();

  read.resolve(denied);
  await refresh;

  expect(client.permissions.get()).toMatchObject({
    authorization: "authorized",
    refreshing: true,
  });
  prompt.reject(new Error("prompt failed"));

  expect(await request).toMatchObject({
    status: "error",
    authorization: "denied",
    refreshing: false,
    error: { code: "NATIVE_REJECTION", operation: "permissions" },
  });
  client.dispose();
});

test("a read parked behind a pending request is dropped when the request succeeds", async () => {
  const mock = createMockAdapter();
  const read = createDeferred<PermissionState>();
  const prompt = createDeferred<PermissionState>();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();

  mock.controls.permission = (options) => {
    if (options === undefined) {
      return read.promise;
    }

    return prompt.promise;
  };

  const refresh = client.permissions.refresh();
  const request = client.permissions.request();

  read.resolve(denied);
  await refresh;
  prompt.resolve({ ...authorized, authorization: "provisional" });
  await request;

  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "provisional",
  });
  client.dispose();
});

test("a refresh made before any start is refused even while a read the background gate started is in flight", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<PermissionState>();

  const read = vi.fn(() => held.promise);

  mock.controls.permission = read;

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.registerBackgroundHandler(async (_event, context) => {
    await context.present({ title: "New message" });
  });

  const background = mock.background(
    observation({
      payload: '{"v":1,"type":"message","event":{"id":"e1"},"data":"x"}',
      presentation: "application-controlled",
    }),
  );

  await flushMicrotasks();
  expect(read).toHaveBeenCalledOnce();

  const refresh = client.permissions.refresh();

  await flushMicrotasks();
  held.resolve(authorized);

  expect(await refresh).toMatchObject({
    status: "error",
    error: { code: "RUNTIME_NOT_STARTED" },
  });
  expect(read).toHaveBeenCalledOnce();
  await background;
  client.dispose();
});

test("a request or a refresh made after disposal is refused even while an earlier call is still in flight", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await flushMicrotasks();

  const held = createDeferred<PermissionState>();

  mock.controls.permission = () => held.promise;

  const first = client.permissions.request();

  client.dispose();

  const request = client.permissions.request();

  expect(await request).toMatchObject({
    status: "error",
    error: { code: "DISPOSED" },
  });
  held.resolve(authorized);
  await first;

  const second = new Chime({ adapter: mock.adapter, schema });

  await second.start();
  await flushMicrotasks();
  mock.controls.permission = () => held.promise;

  const read = second.permissions.refresh();

  second.dispose();

  expect(await second.permissions.refresh()).toMatchObject({
    status: "error",
    error: { code: "DISPOSED" },
  });
  await read;
});
