import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";
import type { ChimeOptions } from "src/types/ChimeOptions";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationSchema } from "src/types/NotificationSchema";
import { Chime } from "src/utils/Chime";
import { ChimeError } from "src/utils/ChimeError";
import { createMockAdapter } from "src/mock/createMockAdapter";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { notification } from "src/utils/notification";

afterEach(() => vi.useRealTimers());

type Options = Pick<
  ChimeOptions<NotificationSchema, NotificationAdapter>,
  "namespace" | "interactions" | "diagnostics"
>;

const catchError = (run: () => object) => {
  try {
    run();
  } catch (error) {
    if (error instanceof ChimeError) {
      return error;
    }

    throw error;
  }

  return undefined;
};

test("configuration contracts reject an invalid namespace, empty names and unsupported actions", () => {
  const mock = createMockAdapter();

  for (const namespace of ["", "x".repeat(257)]) {
    expect(
      () => new Chime({ adapter: mock.adapter, schema: {}, namespace }),
    ).toThrow(expect.objectContaining({ code: "INVALID_CONFIGURATION" }));
  }

  for (const timeout of [0, -1, 0.5, Number.NaN]) {
    expect(
      () =>
        new Chime({
          adapter: mock.adapter,
          schema: {},
          interactions: { timeout },
        }),
    ).toThrow(expect.objectContaining({ code: "INVALID_CONFIGURATION" }));
  }

  expect(
    () => new Chime({ adapter: mock.adapter, schema: { "": z.string() } }),
  ).toThrow(expect.objectContaining({ code: "INVALID_CONFIGURATION" }));
  expect(
    () =>
      new Chime({
        adapter: mock.adapter,
        schema: {
          a: notification({
            schema: z.string(),
            actions: { "": { title: "", execution: "foreground" } },
          }),
        },
      }),
  ).toThrow(expect.objectContaining({ code: "INVALID_CONFIGURATION" }));

  const restricted = {
    ...mock.adapter,
    descriptor: {
      ...mock.adapter.descriptor,
      actions: { foreground: false, background: false, text: false },
    },
  };

  const build = () =>
    new Chime({
      adapter: restricted,
      schema: {
        a: notification({
          schema: z.string(),
          actions: { open: { title: "Open", execution: "foreground" } },
        }),
      },
    });

  expect(build).toThrow(
    expect.objectContaining({
      code: "INVALID_CONFIGURATION",
      operation: "schema.action",
    }),
  );
  expect(build).toThrow(
    'mock cannot run foreground actions, but "a" declares the action "open"',
  );
});

test("declaring background support without an implementation cannot report successful registration", async () => {
  const mock = createMockAdapter();

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: { ...mock.adapter.descriptor, operations: ["background"] },
    acquire: () => ({ ports: {}, ready: Promise.resolve(undefined) }),
  });

  const client = new Chime({ adapter, schema: {} });

  expect(await client.registerBackgroundHandler(() => undefined)).toMatchObject(
    { status: "failed", error: { code: "INVALID_CONFIGURATION" } },
  );
  client.dispose();
});

test("every option is guarded and the message says what is allowed", () => {
  const mock = createMockAdapter();

  const cases: Array<[Options, string, RegExp]> = [
    [{ namespace: "" }, "namespace", /1 to 256 characters/],
    [{ namespace: "x".repeat(257) }, "namespace", /1 to 256 characters/],
    [
      { interactions: { timeout: -1 } },
      "interactions.timeout",
      /whole number from 1 to 2147483647/,
    ],
    [
      { interactions: { timeout: Number.POSITIVE_INFINITY } },
      "interactions.timeout",
      /whole number/,
    ],
    [
      { diagnostics: { history: -1 } },
      "diagnostics.history",
      /whole number from 0 to 10000/,
    ],
    [
      { diagnostics: { history: 10_001 } },
      "diagnostics.history",
      /from 0 to 10000/,
    ],
    [{ diagnostics: { history: 0.5 } }, "diagnostics.history", /whole number/],
  ];

  for (const [options, name, allowed] of cases) {
    const thrown = catchError(
      () => new Chime({ adapter: mock.adapter, schema: {}, ...options }),
    );

    expect(thrown).toMatchObject({
      name: "ChimeError",
      code: "INVALID_CONFIGURATION",
      operation: `configuration.${name}`,
    });
    expect(thrown?.message).toMatch(allowed);
    expect(thrown?.message).toContain(`(configuration.${name})`);
  }

  expect(mock.calls.acquire).toBe(0);
});

test("a non-string namespace is refused", () => {
  const mock = createMockAdapter();

  const thrown = catchError(
    () =>
      new Chime({
        adapter: mock.adapter,
        schema: {},
        // @ts-expect-error A namespace is a string.
        namespace: 7,
      }),
  );

  expect(thrown).toMatchObject({
    code: "INVALID_CONFIGURATION",
    operation: "configuration.namespace",
  });
});

test("the edges of every bound are accepted", () => {
  const mock = createMockAdapter();

  for (const options of [
    { namespace: "x" },
    { namespace: "x".repeat(256) },
    { interactions: { timeout: 1 } },
    { interactions: { timeout: 2_147_483_647 } },
    { diagnostics: { history: 0 } },
    { diagnostics: { history: 10_000 } },
  ]) {
    new Chime({ adapter: mock.adapter, schema: {}, ...options }).dispose();
  }
});

test("schema names and actions are refused with a message that says what is allowed", () => {
  const mock = createMockAdapter();

  const name = catchError(
    () => new Chime({ adapter: mock.adapter, schema: { "": z.string() } }),
  );

  expect(name).toMatchObject({ operation: "schema.name" });
  expect(name?.message).toContain("1 to 256 characters");

  const long = catchError(
    () =>
      new Chime({
        adapter: mock.adapter,
        schema: { ["x".repeat(257)]: z.string() },
      }),
  );

  expect(long).toMatchObject({ operation: "schema.name" });

  const action = catchError(
    () =>
      new Chime({
        adapter: mock.adapter,
        schema: {
          a: notification({
            schema: z.string(),
            actions: { open: { title: "", execution: "foreground" } },
          }),
        },
      }),
  );

  expect(action).toMatchObject({ operation: "schema.action" });
  expect(action?.message).toContain("non-empty id and a non-empty title");
});

test("the default clock reads the time at every call, so fake timers move it", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2030, 0, 1));

  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema: {} });

  await client.start();
  await client.permissions.refresh();
  expect(client.permissions.get().checked).toEqual({
    at: Date.UTC(2030, 0, 1),
  });

  vi.setSystemTime(Date.UTC(2030, 0, 2));
  await client.permissions.refresh();
  expect(client.permissions.get().checked).toEqual({
    at: Date.UTC(2030, 0, 2),
  });
  client.dispose();
});
