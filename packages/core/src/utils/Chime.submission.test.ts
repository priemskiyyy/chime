import { runInNewContext } from "node:vm";
import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NativePorts } from "src/types/NativePorts";
import type { NativeResult } from "src/types/NativeResult";
import type { NotificationRef } from "src/types/NotificationRef";
import { Chime } from "src/utils/Chime";
import { ChimeError } from "src/utils/ChimeError";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { notification } from "src/utils/notification";
import { expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      open: { title: "Open", execution: "foreground" },
      read: { title: "Read", execution: "background" },
    },
  }),
};

const request = {
  id: "one",
  type: "message",
  data: { conversation: { id: "a" } },
  content: { title: "Hello" },
} satisfies Parameters<
  Chime<typeof schema, ReturnType<typeof create>["adapter"]>["display"]
>[0];

const create = (ports: NativePorts) => {
  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "local",
      operations: [
        "display",
        "schedule",
        "displayed.dismiss",
        "scheduled.cancel",
      ],
      resources: [],
      actions: { foreground: true, background: true, text: false },
    },
    acquire: () => ({ ports, ready: Promise.resolve() }),
  });

  return { adapter, client: new Chime({ adapter, schema, now: () => 1_000 }) };
};

const accepted = (ref: NotificationRef): NativeResult<NotificationRef> => ({
  status: "accepted",
  value: ref,
});

test("a notification carries every action its type declares, copied from the schema", async () => {
  const submitted: NativeNotificationRequest[] = [];

  const { client } = create({
    display: (native) => {
      submitted.push(native);

      return Promise.resolve(accepted(native.ref));
    },
  });

  await client.start();

  expect(await client.display(request)).toMatchObject({ status: "submitted" });
  expect(submitted.map(({ actions }) => actions.map(({ id }) => id))).toEqual([
    ["open", "read"],
  ]);
  expect(submitted[0]?.actions[0]).toEqual({
    id: "open",
    title: "Open",
    execution: "foreground",
  });
  client.dispose();
});

test("the adapter is handed the iOS category of the Chime's namespace for each type with actions", async () => {
  const categories: (string | undefined)[] = [];

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "categories",
      operations: [],
      resources: [],
      actions: { foreground: true, background: true, text: false },
    },
    acquire: ({ definitions }) => {
      categories.push(definitions.get("message")?.ios.category?.id);

      return { ports: {}, ready: Promise.resolve() };
    },
  });

  const client = new Chime({ adapter, schema, namespace: "app" });

  await client.start();

  expect(categories).toEqual(["app.message"]);
  client.dispose();
});

test("a type with no actions carries none", async () => {
  const submitted: string[][] = [];

  const plain = new Chime({
    adapter: createNotificationAdapter({
      native: {},
      descriptor: {
        id: "plain",
        operations: ["display"],
        resources: [],
        actions: { foreground: true, background: true, text: false },
      },
      acquire: () => ({
        ports: {
          display: (native) => {
            submitted.push(native.actions.map(({ id }) => id));

            return Promise.resolve(accepted(native.ref));
          },
        },
        ready: Promise.resolve(),
      }),
    }),
    schema: { note: z.string() },
  });

  await plain.start();
  await plain.display({
    id: "one",
    type: "note",
    data: "hello",
    content: { title: "Hello" },
  });

  expect(submitted).toEqual([[]]);
  plain.dispose();
});

test("data the schema refuses never reaches the adapter", async () => {
  const { client } = create({
    display: () => Promise.reject(new Error("must not run")),
  });

  await client.start();

  expect(
    await client.display({
      ...request,
      // @ts-expect-error The conversation id is a string.
      data: { conversation: { id: 7 } },
    }),
  ).toMatchObject({
    status: "failed",
    error: { code: "INVALID_PAYLOAD", operation: "validate" },
  });
  client.dispose();
});

test("data of another realm is data, and its date or class instance is not", async () => {
  const { client } = create({
    display: (native) => Promise.resolve(accepted(native.ref)),
  });

  const display = (source: string): unknown => {
    const data: unknown = runInNewContext(`(${source})`);

    return Reflect.apply(client.display, client, [{ ...request, data }]);
  };

  await client.start();

  expect(await display('{ conversation: { id: "a" } }')).toMatchObject({
    status: "submitted",
  });

  for (const source of ["new Date(0)", "new (class Message {})()"]) {
    expect(await display(source)).toMatchObject({
      status: "failed",
      error: { code: "INVALID_PAYLOAD", operation: "json.object" },
    });
  }

  client.dispose();
});

test("a schedule request is prepared like a display request, then handed the moment in epoch milliseconds", async () => {
  const scheduled: { at: number }[] = [];

  const { client } = create({
    schedule: (native, trigger) => {
      scheduled.push(trigger);

      return Promise.resolve(accepted(native.ref));
    },
  });

  await client.start();

  const at = 5_000;

  expect(
    await client.schedule({
      ...request,
      id: "",
      trigger: { at },
    }),
  ).toMatchObject({ status: "failed", error: { code: "INVALID_PAYLOAD" } });
  expect(
    await client.schedule({
      ...request,
      trigger: { at },
    }),
  ).toMatchObject({ status: "submitted" });
  expect(scheduled).toEqual([{ at: 5_000 }]);
  client.dispose();
});

test("a removal the native side refuses fails, and one that outlives its timeout stays unknown", async () => {
  const refusal = new ChimeError({
    code: "NATIVE_REJECTION",
    operation: "displayed.dismiss",
  });

  let answer: Promise<NativeResult<undefined>> = Promise.resolve({
    status: "rejected",
    error: refusal,
  });

  const { client } = create({
    displayed: {
      list: () => Promise.resolve({ refs: [], completeness: "complete" }),
      dismiss: () => answer,
    },
  });

  await client.start();

  expect(await client.displayed.dismiss("one")).toMatchObject({
    status: "failed",
    error: refusal,
  });

  answer = new Promise(() => undefined);

  expect(await client.displayed.dismiss("one", { timeout: 5 })).toMatchObject({
    status: "unknown",
    error: { code: "TIMEOUT", outcome: "unknown" },
  });
  client.dispose();
});

test("a removal whose native call rejects fails without locking the reference", async () => {
  const dismiss = vi
    .fn<NonNullable<NativePorts["displayed"]>["dismiss"]>()
    .mockRejectedValueOnce(new Error("secret token"))
    .mockResolvedValue({ status: "accepted", value: undefined });

  const { client } = create({
    displayed: {
      list: () => Promise.resolve({ refs: [], completeness: "complete" }),
      dismiss,
    },
  });

  await client.start();

  const failed = await client.displayed.dismiss("one");

  expect(failed).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", outcome: "unknown" },
  });
  expect(JSON.stringify(failed)).not.toContain("secret");
  expect(await client.displayed.dismiss("one")).toMatchObject({
    status: "submitted",
  });
  expect(dismiss).toHaveBeenCalledTimes(2);
  client.dispose();
});
