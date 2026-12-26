import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import { Chime } from "src/utils/Chime";
import { observation } from "src/utils/Chime.fixture";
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

test("construction and every passive handle stay cold", () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema: Schema });

  expect(client.status.get().state).toBe("idle");
  expect(client.permissions.get().status).toBe("uninitialized");
  expect(client.push.get().status).toBe("uninitialized");
  expect(client.interactions.get()).toEqual([]);
  expect(client.native).toEqual({ status: "unavailable" });
  expect(client.operations).toEqual(mock.adapter.descriptor.operations);
  expect(Object.isFrozen(client.operations)).toBe(true);
  client.events.on("received", () => undefined)();
  client.diagnostics.on(() => undefined)();
  client.status.subscribe(() => undefined)();

  expect(mock.calls).toEqual({
    acquire: 0,
    dispose: 0,
    permission: 0,
    registration: 0,
    background: 0,
  });
  client.dispose();
});

test("initial public snapshots are immutable before the first native callback", () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema: Schema });

  const snapshots = [
    client.status.get(),
    client.permissions.get(),
    client.push.get(),
    client.push.get().endpoints,
    client.interactions.get(),
    client.diagnostics.get(),
    client.diagnostics.get().history,
    client.badge.get(),
  ];

  for (const snapshot of snapshots) {
    expect(Object.isFrozen(snapshot)).toBe(true);
  }

  expect(() =>
    client.push.get().endpoints.push({
      provider: "mock",
      kind: "mock-token",
      value: "injected",
    }),
  ).toThrow(TypeError);
  expect(client.push.get().endpoints).toEqual([]);
  client.dispose();
});

test("concurrent start joins and disposal neither deletes tokens nor notifications", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema: Schema });
  const first = client.start();
  const second = client.start();

  expect(first).toBe(second);
  expect(await first).toMatchObject({ status: "active" });
  expect(mock.calls.acquire).toBe(1);
  expect(mock.calls.registration).toBe(0);

  client.dispose();
  client.dispose();

  expect(mock.calls.dispose).toBe(1);
  expect((await client.start()).status).toBe("failed");
  expect(client.status.get().state).toBe("disposed");
});

test("resource conflict leaves the first runtime intact and acquisition rollback releases claims", async () => {
  const mock = createMockAdapter();
  const first = new Chime({ adapter: mock.adapter, schema: Schema });
  const second = new Chime({ adapter: mock.adapter, schema: Schema });

  await first.start();

  expect(await second.start()).toMatchObject({
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  });
  expect(first.status.get().state).toBe("active");

  first.dispose();

  expect((await second.start()).status).toBe("active");
  second.dispose();
});

test("a start and a background registration that both lose a resource conflict fail together, in either order", async () => {
  const mock = createMockAdapter();
  const first = new Chime({ adapter: mock.adapter, schema: Schema });
  const second = new Chime({ adapter: mock.adapter, schema: Schema });
  const third = new Chime({ adapter: mock.adapter, schema: Schema });

  await first.start();

  const registered = second.registerBackgroundHandler(() => undefined);
  const started = second.start();

  const reversedStart = third.start();
  const reversedRegistered = third.registerBackgroundHandler(() => undefined);

  const conflict = {
    status: "failed",
    error: { code: "OWNERSHIP_CONFLICT" },
  };

  expect(await registered).toMatchObject(conflict);
  expect(await started).toMatchObject(conflict);
  expect(await reversedStart).toMatchObject(conflict);
  expect(await reversedRegistered).toMatchObject(conflict);
  expect(second.native.status).toBe("unavailable");
  expect(third.native.status).toBe("unavailable");

  first.dispose();

  expect((await second.start()).status).toBe("active");
  expect(second.native.status).toBe("available");
  second.dispose();
  third.dispose();
});

test("background registration is synchronous, independent and shared with startup", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema: Schema });
  const received: string[] = [];

  const handler = () => {
    received.push("background");
  };

  const registration = client.registerBackgroundHandler(handler);

  expect(mock.calls.background).toBe(1);
  expect(client.status.get().state).toBe("idle");
  expect(client.registerBackgroundHandler(handler)).toBe(registration);
  expect(() => client.registerBackgroundHandler(() => undefined)).toThrow(
    expect.objectContaining({ code: "BACKGROUND_HANDLER_CONFLICT" }),
  );
  await mock.background(observation());

  expect(received).toEqual(["background"]);
  await client.start();

  expect(mock.calls.acquire).toBe(1);
  client.dispose();
});
