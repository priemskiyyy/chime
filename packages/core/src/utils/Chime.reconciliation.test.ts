import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { LocalNotificationRequest } from "src/types/LocalNotificationRequest";
import type { NativeResult } from "src/types/NativeResult";
import type { NotificationRef } from "src/types/NotificationRef";
import type { PermissionState } from "src/types/PermissionState";
import { Chime } from "src/utils/Chime";
import { createRejectable, flushMicrotasks } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { notification } from "src/utils/notification";

const Schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      read: { title: "Read", execution: "background" },
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string().trim().min(1),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};

afterEach(() => vi.useRealTimers());

test("native timeout is unknown, prevents a conflicting retry and reconciles a late answer", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const pending = createDeferred<NativeResult<NotificationRef>>();

  mock.controls.display = () => pending.promise;

  const client = new Chime({ adapter: mock.adapter, schema: Schema });

  const request = {
    id: "message",
    type: "message",
    data: { conversation: { id: "a" } },
    content: { title: "Message" },
  } satisfies LocalNotificationRequest<typeof Schema>;

  await client.start();

  const submission = client.display(request, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect((await submission).status).toBe("unknown");
  expect(await client.display(request)).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  expect(mock.submissions).toHaveLength(1);

  const ref = mock.submissions[0]?.ref;

  if (ref === undefined) {
    throw new Error("Missing submission reference");
  }

  pending.resolve({ status: "accepted", value: ref });
  await flushMicrotasks();

  expect((await client.display(request)).status).toBe("submitted");
  expect(mock.submissions).toHaveLength(2);
  client.dispose();
});

test("permission requests join by effective options and fence older reads", async () => {
  const mock = createMockAdapter();
  const oldRead = createDeferred<PermissionState>();
  const prompted = createDeferred<PermissionState>();

  mock.controls.permission = (options) => {
    if (options !== undefined) {
      return prompted.promise;
    }

    return oldRead.promise;
  };

  const client = new Chime({ adapter: mock.adapter, schema: Schema });

  await client.start();

  const first = client.permissions.request();

  expect(client.permissions.request()).toBe(first);
  expect(await client.permissions.request({ sound: false })).toMatchObject({
    error: { code: "PERMISSION_REQUEST_CONFLICT" },
  });
  prompted.resolve({
    authorization: "authorized",
    canAsk: "no",
    settings: { alert: "enabled", sound: "enabled", badge: "enabled" },
  });
  await first;
  oldRead.resolve({
    authorization: "denied",
    canAsk: "no",
    settings: { alert: "disabled", sound: "disabled", badge: "disabled" },
  });
  await flushMicrotasks();

  expect(client.permissions.get().authorization).toBe("authorized");
  expect(mock.calls.permission).toBe(1);
  client.dispose();
});

test("registration rotation outranks an older acquisition and diagnostics expose no tokens", async () => {
  const mock = createMockAdapter();

  const pending =
    createDeferred<Awaited<ReturnType<typeof mock.controls.registration>>>();

  mock.controls.registration = () => pending.promise;

  const client = new Chime({
    adapter: mock.adapter,
    schema: Schema,
    diagnostics: { history: 5 },
  });

  await client.start();

  const registration = client.push.register();

  mock.rotate({
    endpoints: [{ provider: "mock", kind: "mock-token", value: "new-secret" }],
    freshness: "current",
    subscription: "opted-in",
  });
  pending.resolve({
    endpoints: [{ provider: "mock", kind: "mock-token", value: "old-secret" }],
    freshness: "current",
    subscription: "opted-in",
  });
  await registration;

  expect(client.push.get().endpoints[0]?.value).toBe("new-secret");
  expect(JSON.stringify(client.diagnostics.get())).not.toContain("secret");
  client.dispose();
});

const failMissingRef = (): never => {
  throw new Error("Missing submission reference");
};

const local = {
  id: "message",
  type: "message",
  data: { conversation: { id: "a" } },
  content: { title: "Message" },
} satisfies LocalNotificationRequest<typeof Schema>;

test("a rejected native call is a redacted definitive failure and does not lock the identity", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema: Schema });

  await client.start();
  mock.controls.display = () => Promise.reject(new Error("secret token"));

  const failed = await client.display(local);

  expect(failed).toMatchObject({
    status: "failed",
    error: {
      code: "NATIVE_REJECTION",
      operation: "native.submit",
      outcome: "unknown",
    },
  });
  expect(JSON.stringify(failed)).not.toContain("secret");

  mock.controls.display = (native) =>
    Promise.resolve({ status: "accepted", value: native.ref });

  expect(await client.display(local)).toMatchObject({ status: "submitted" });
  expect(mock.submissions).toHaveLength(2);
  client.dispose();
});

test("a late rejection after a timeout clears the doubt, while a timeout alone keeps it", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const late = createRejectable<NativeResult<NotificationRef>>();

  mock.controls.display = () => late.promise;

  const client = new Chime({ adapter: mock.adapter, schema: Schema });

  await client.start();

  const submission = client.display(local, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect((await submission).status).toBe("unknown");
  expect(await client.display(local)).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  late.reject(new Error("secret token"));
  await flushMicrotasks();
  mock.controls.display = (native) =>
    Promise.resolve({ status: "accepted", value: native.ref });

  expect(await client.display(local)).toMatchObject({ status: "submitted" });
  expect(mock.submissions).toHaveLength(2);
  client.dispose();
});

test("a successful read of the world does not settle a timed out display: only the SDK's late answer does", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const pending = createDeferred<NativeResult<NotificationRef>>();

  mock.controls.display = () => pending.promise;

  const client = new Chime({ adapter: mock.adapter, schema: Schema });

  const request = {
    id: "message",
    type: "message",
    data: { conversation: { id: "a" } },
    content: { title: "Message" },
  } satisfies LocalNotificationRequest<typeof Schema>;

  await client.start();

  const submission = client.display(request, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  expect((await submission).status).toBe("unknown");
  expect((await client.displayed.list()).status).toBe("ready");
  expect((await client.badge.refresh()).status).toBe("ready");
  expect((await client.permissions.refresh()).status).toBe("ready");
  expect(await client.display(request)).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });
  client.dispose();
});

test("a late accepted answer to a timed out display is reported as reconciled submitted", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const late = createDeferred<NativeResult<NotificationRef>>();

  mock.controls.display = () => late.promise;

  const client = new Chime({ adapter: mock.adapter, schema: Schema });
  const codes: DiagnosticCode[] = [];

  client.diagnostics.on(({ code }) => {
    codes.push(code);
  });
  await client.start();

  const submission = client.display(local, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  expect((await submission).status).toBe("unknown");

  late.resolve({
    status: "accepted",
    value: mock.submissions[0]?.ref ?? failMissingRef(),
  });
  await flushMicrotasks();

  expect(codes).toEqual([
    "operation.unknown",
    "operation.reconciled.submitted",
  ]);
  client.dispose();
});

test("a late rejected answer to a timed out display is reported as reconciled failed", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const late = createRejectable<NativeResult<NotificationRef>>();

  mock.controls.display = () => late.promise;

  const client = new Chime({ adapter: mock.adapter, schema: Schema });
  const codes: DiagnosticCode[] = [];

  client.diagnostics.on(({ code }) => {
    codes.push(code);
  });
  await client.start();

  const submission = client.display(local, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);
  expect((await submission).status).toBe("unknown");

  late.reject(new Error("secret token"));
  await flushMicrotasks();

  expect(codes).toEqual(["operation.unknown", "operation.reconciled.failed"]);
  client.dispose();
});
