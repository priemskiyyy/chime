import { expect, test } from "vitest";
import { z } from "zod";

import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import { notification } from "src/utils/notification";
import { getDefinitions } from "src/utils/internal/schema/getDefinitions";

const descriptor: AdapterDescriptor = {
  id: "defined",
  operations: [],
  resources: [],
  actions: { foreground: true, background: true, text: true },
};

const namespace = "app";

test("definitions list every notification in schema order, with frozen action metadata", () => {
  const definitions = getDefinitions({
    schema: {
      plain: z.string(),
      message: notification({
        schema: z.string(),
        actions: {
          open: { title: "Open", execution: "foreground" },
          reply: {
            title: "Reply",
            execution: "foreground",
            input: z.string(),
            text: { placeholder: "Reply", submit: "Send" },
          },
        },
      }),
    },
    descriptor,
    namespace,
  });

  expect(
    [...definitions.values()].map((definition) => definition.type),
  ).toEqual(["plain", "message"]);
  expect(definitions.get("plain")).toEqual({
    type: "plain",
    actions: [],
    ios: {},
  });
  expect(definitions.get("message")).toEqual({
    type: "message",
    ios: { category: { id: "app.message" } },
    actions: [
      { id: "open", title: "Open", execution: "foreground" },
      {
        id: "reply",
        title: "Reply",
        execution: "foreground",
        text: { placeholder: "Reply", submit: "Send" },
      },
    ],
  });
  expect(definitions.get("missing")).toBeUndefined();
  expect(Object.isFrozen(definitions.get("message")?.actions)).toBe(true);
  expect(Object.isFrozen(definitions.get("message")?.actions[1])).toBe(true);
  expect(Object.isFrozen(definitions.get("message")?.ios.category)).toBe(true);
});

test("a type that declares actions gets the iOS category of its namespace and name, and no other type does", () => {
  const schema = {
    a: notification({
      schema: z.string(),
      actions: { open: { title: "Open", execution: "foreground" } },
    }),
    b: notification({ schema: z.string(), actions: {} }),
    c: z.string(),
  };

  const first = getDefinitions({ schema, descriptor, namespace: "first" });
  const second = getDefinitions({ schema, descriptor, namespace: "second" });

  expect(first.get("a")?.ios).toEqual({ category: { id: "first.a" } });
  expect(second.get("a")?.ios).toEqual({ category: { id: "second.a" } });
  expect(first.get("b")?.ios).toEqual({});
  expect(first.get("c")?.ios).toEqual({});
});

const reply = {
  message: notification({
    schema: z.string(),
    actions: {
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string(),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};

const read = {
  message: notification({
    schema: z.string(),
    actions: { read: { title: "Read", execution: "background" } },
  }),
};

test("an action the adapter cannot run is refused with the adapter, the type, the action and the remedy", () => {
  const build =
    (
      schema: Parameters<typeof getDefinitions>[0]["schema"],
      actions: AdapterDescriptor["actions"],
    ) =>
    () =>
      getDefinitions({
        schema,
        descriptor: { ...descriptor, actions },
        namespace,
      });

  expect(
    build(reply, { foreground: false, background: true, text: true }),
  ).toThrow(
    expect.objectContaining({
      code: "INVALID_CONFIGURATION",
      operation: "schema.action",
      message:
        'defined cannot run foreground actions, but "message" declares the action "reply" with execution "foreground". Use execution "background", or an adapter that runs foreground actions. (schema.action)',
    }),
  );
  expect(
    build(read, { foreground: true, background: false, text: true }),
  ).toThrow(
    expect.objectContaining({
      code: "INVALID_CONFIGURATION",
      message:
        'defined cannot run background actions, but "message" declares the action "read" with execution "background". Use execution "foreground", or an adapter that runs background actions. (schema.action)',
    }),
  );
  expect(
    build(read, { foreground: false, background: false, text: false }),
  ).toThrow(
    expect.objectContaining({
      message:
        'defined cannot run background actions, but "message" declares the action "read" with execution "background". Remove the action, or use an adapter that runs background actions. (schema.action)',
    }),
  );
});

test("a text input the adapter cannot take is refused with the adapter, the type, the action and the remedy", () => {
  expect(() =>
    getDefinitions({
      schema: reply,
      descriptor: {
        ...descriptor,
        actions: { foreground: true, background: true, text: false },
      },
      namespace,
    }),
  ).toThrow(
    expect.objectContaining({
      code: "INVALID_CONFIGURATION",
      operation: "schema.action",
      message:
        'defined cannot take text input, but "message" declares the action "reply" with an input. Remove the input, or use an adapter that supports text replies. (schema.action)',
    }),
  );
});
