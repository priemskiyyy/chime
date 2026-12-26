import { expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { PermissionState } from "src/types/PermissionState";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";

const schema = { message: z.string() };

const note = {
  id: "one",
  type: "message",
  data: "hello",
  content: { title: "Hello" },
} satisfies Parameters<Chime<typeof schema, NotificationAdapter>["display"]>[0];

const permission = (
  authorization: PermissionState["authorization"],
): PermissionState => ({
  authorization,
  canAsk: "no",
  settings: { alert: "enabled", sound: "enabled", badge: "enabled" },
});

const create = async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema, now: () => 1_000 });

  await client.start();

  return { mock, client };
};

test("a trigger that is not a future number of milliseconds answers INVALID_TRIGGER instead of throwing", async () => {
  const { mock, client } = await create();

  const results = await Promise.all([
    // @ts-expect-error A trigger carries epoch milliseconds, not a string.
    client.schedule({ ...note, trigger: { at: "2030-01-01T00:00:00Z" } }),
    // @ts-expect-error A trigger carries epoch milliseconds, not a Date.
    client.schedule({ ...note, trigger: { at: new Date(5_000) } }),
    // @ts-expect-error A trigger carries epoch milliseconds, not null.
    client.schedule({ ...note, trigger: { at: null } }),
    // @ts-expect-error A trigger needs its moment.
    client.schedule({ ...note, trigger: {} }),
    // @ts-expect-error A trigger is an object.
    client.schedule({ ...note, trigger: null }),
    // @ts-expect-error A schedule needs a trigger.
    client.schedule(note),
    client.schedule({ ...note, trigger: { at: Number.NaN } }),
    client.schedule({ ...note, trigger: { at: Number.POSITIVE_INFINITY } }),
    client.schedule({ ...note, trigger: { at: 1_000 } }),
    client.schedule({ ...note, trigger: { at: 999 } }),
  ]);

  for (const result of results) {
    expect(result).toMatchObject({
      status: "failed",
      error: {
        code: "INVALID_TRIGGER",
        operation: "schedule",
        outcome: "not-started",
      },
    });
  }

  expect(mock.submissions).toEqual([]);
  expect(
    await client.schedule({ ...note, trigger: { at: 1_001 } }),
  ).toMatchObject({ status: "submitted" });
  client.dispose();
});

test("a trigger that fell into the past while the permission was re-read is refused, and the lane stays free", async () => {
  let now = 1_000;

  const mock = createMockAdapter();
  const held = createDeferred<PermissionState>();

  const read = vi
    .fn<() => Promise<PermissionState>>()
    .mockResolvedValueOnce(permission("denied"))
    .mockImplementationOnce(() => held.promise)
    .mockResolvedValue(permission("authorized"));

  mock.controls.permission = read;

  const client = new Chime({ adapter: mock.adapter, schema, now: () => now });

  await client.start();
  await flushMicrotasks();

  const pending = client.schedule({
    ...note,
    trigger: { at: 5_000 },
  });

  await flushMicrotasks();
  now = 6_000;
  held.resolve(permission("authorized"));

  expect(await pending).toMatchObject({
    status: "failed",
    error: {
      code: "INVALID_TRIGGER",
      operation: "schedule",
      outcome: "not-started",
    },
  });
  expect(mock.submissions).toEqual([]);

  expect(
    await client.schedule({ ...note, trigger: { at: 9_000 } }),
  ).toMatchObject({ status: "submitted" });
  expect(mock.submissions).toHaveLength(1);
  client.dispose();
});

test("content without a title or a body is refused at runtime, naming the content", async () => {
  const { mock, client } = await create();
  const trigger = { at: 5_000 };

  const displays = await Promise.all([
    client.display({ ...note, content: { title: "" } }),
    client.display({ ...note, content: { title: "", body: "" } }),
    // @ts-expect-error Content needs a title or a body.
    client.display({ ...note, content: {} }),
    // @ts-expect-error A subtitle alone is not text.
    client.display({ ...note, content: { subtitle: "Only a subtitle" } }),
    // @ts-expect-error Content is an object.
    client.display({ ...note, content: null }),
  ]);

  const schedules = await Promise.all([
    client.schedule({ ...note, trigger, content: { title: "" } }),
    // @ts-expect-error Content needs a title or a body.
    client.schedule({ ...note, trigger, content: {} }),
    // @ts-expect-error Content is an object.
    client.schedule({ ...note, trigger, content: null }),
  ]);

  for (const result of displays) {
    expect(result).toMatchObject({
      status: "failed",
      error: { code: "INVALID_PAYLOAD", operation: "display.content" },
    });
  }

  for (const result of schedules) {
    expect(result).toMatchObject({
      status: "failed",
      error: { code: "INVALID_PAYLOAD", operation: "schedule.content" },
    });
  }

  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a body alone is enough content, and a title alone too", async () => {
  const { mock, client } = await create();

  expect(
    await client.display({ ...note, id: "a", content: { body: "Only text" } }),
  ).toMatchObject({ status: "submitted" });
  expect(
    await client.display({ ...note, id: "b", content: { title: "Only text" } }),
  ).toMatchObject({ status: "submitted" });
  expect(mock.submissions).toHaveLength(2);
  client.dispose();
});

test("an invalid id is labelled as the id, for display and for schedule", async () => {
  const { mock, client } = await create();
  const trigger = { at: 5_000 };

  for (const id of ["", "x".repeat(257)]) {
    expect(await client.display({ ...note, id })).toMatchObject({
      status: "failed",
      error: { code: "INVALID_PAYLOAD", operation: "display.id" },
    });
    expect(await client.schedule({ ...note, id, trigger })).toMatchObject({
      status: "failed",
      error: { code: "INVALID_PAYLOAD", operation: "schedule.id" },
    });
  }

  expect(mock.submissions).toEqual([]);
  client.dispose();
});
