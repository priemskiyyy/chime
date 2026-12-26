import { expect, test } from "vitest";
import { z } from "zod";

import { decodeEnvelope } from "src/utils/protocol/decodeEnvelope";
import { encodeEnvelope } from "src/utils/protocol/encodeEnvelope";
import { notification } from "src/utils/notification";
import { PROTOCOL_LIMITS } from "src/utils/constants/limits";
import { decodeNotificationRef } from "src/utils/protocol/decodeNotificationRef";
import type { JsonValue } from "src/types/JsonValue";
import type { StandardSchema } from "src/types/StandardSchema";

const Schema = {
  reminder: z.object({ at: z.string().transform((value) => new Date(value)) }),
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string().min(1),
        text: { placeholder: "Reply", submit: "Send" },
      },
      read: { title: "Mark read", execution: "background" },
    },
  }),
};

test("encoding retains input while decoding returns transformed output", () => {
  const encoded = encodeEnvelope(Schema, {
    type: "reminder",
    event: { id: "event-1" },
    data: { at: "2026-09-29T12:00:00.000Z" },
  });

  expect(encoded.status).toBe("encoded");

  if (encoded.status !== "encoded") {
    throw new Error("Expected a valid envelope");
  }

  expect(encoded.value).toBe(
    '{"v":1,"type":"reminder","event":{"id":"event-1"},"data":{"at":"2026-09-29T12:00:00.000Z"}}',
  );

  const decoded = decodeEnvelope(Schema, encoded.value);

  expect(decoded.status).toBe("valid");

  if (decoded.status !== "valid" || decoded.notification.type !== "reminder") {
    throw new Error("Expected a typed reminder");
  }

  expect(decoded.notification.data.at).toEqual(
    new Date("2026-09-29T12:00:00.000Z"),
  );
  expect(decoded.envelope.data).toEqual({ at: "2026-09-29T12:00:00.000Z" });
});

test("missing, future and unrecognized envelopes stay outside typed dispatch", () => {
  expect(decodeEnvelope(Schema, undefined)).toEqual({
    status: "unrecognized",
    reason: "missing-envelope",
  });
  expect(decodeEnvelope(Schema, '{"v":2}')).toEqual({
    status: "unrecognized",
    reason: "unsupported-version",
  });
  expect(
    decodeEnvelope(
      Schema,
      '{"v":1,"type":"other","event":{"id":"x"},"data":null}',
    ),
  ).toEqual({ status: "unrecognized", reason: "unknown-type" });
  expect(decodeEnvelope(Schema, "{").status).toBe("invalid");
});

test("input is copied before the caller can change it", () => {
  const data = { conversation: { id: "original" } };

  const encoded = encodeEnvelope(Schema, {
    type: "message",
    event: { id: "event-1" },
    data,
  });

  data.conversation.id = "changed";

  expect(encoded.status).toBe("encoded");

  if (encoded.status === "encoded") {
    expect(encoded.envelope.data).toEqual({ conversation: { id: "original" } });
    expect(Object.isFrozen(encoded.envelope.data)).toBe(true);
  }
});

test("conditional async validation is rejected without dispatching its late result", async () => {
  const AsyncSchema = { task: z.string().refine(async () => false) };

  const result = encodeEnvelope(AsyncSchema, {
    type: "task",
    event: { id: "async" },
    data: "value",
  });

  expect(result.status).toBe("invalid");

  if (result.status === "invalid") {
    expect(result.error.code).toBe("ASYNC_VALIDATION_UNSUPPORTED");
  }

  await Promise.resolve();
});

test("prototype names cannot resolve inherited schemas", () => {
  expect(
    decodeEnvelope(
      Schema,
      '{"v":1,"type":"constructor","event":{"id":"x"},"data":{}}',
    ),
  ).toEqual({ status: "unrecognized", reason: "unknown-type" });
});

test("Standard Schema's marker takes precedence over a provider's incidental schema property", () => {
  const validator = Object.assign(
    z.string().transform((value) => value.length),
    { schema: "provider metadata" },
  );

  const schema = { message: validator };

  const encoded = encodeEnvelope(schema, {
    type: "message",
    event: { id: "one" },
    data: "hello",
  });

  if (encoded.status !== "encoded") {
    throw encoded.error;
  }

  expect(decodeEnvelope(schema, encoded.value)).toMatchObject({
    status: "valid",
    notification: { data: 5 },
  });
});

test("malformed envelope fields fail at the wire boundary", () => {
  const valid = {
    v: 1,
    type: "message",
    event: { id: "event" },
    data: { conversation: { id: "one" } },
  };

  const malformed: JsonValue[] = [
    null,
    [],
    1,
    {},
    { ...valid, v: 0 },
    { ...valid, v: 1.5 },
    { ...valid, type: "" },
    { ...valid, type: "x".repeat(257) },
    { ...valid, event: null },
    { ...valid, event: [] },
    { ...valid, event: { id: "" } },
    { ...valid, event: { id: "x".repeat(257) } },
    { v: 1, type: "message", event: { id: "one" } },
    { ...valid, created: null },
    { ...valid, created: [] },
    { ...valid, created: { at: "today" } },
    { ...valid, expires: false },
    { ...valid, audience: [] },
    { ...valid, audience: null },
    { ...valid, audience: { user: { id: "" } } },
    { ...valid, audience: { account: [] } },
    { ...valid, data: "bad-schema-input" },
  ];

  for (const envelope of malformed) {
    expect(
      decodeEnvelope(Schema, JSON.stringify(envelope)),
      JSON.stringify(envelope),
    ).toMatchObject({ status: "invalid", error: { code: "INVALID_PAYLOAD" } });
  }

  expect(decodeEnvelope(Schema, valid).status).toBe("invalid");
  expect(
    decodeEnvelope(Schema, "x".repeat(PROTOCOL_LIMITS.bytes + 1)).status,
  ).toBe("invalid");
});

test("timestamps and audience hints survive without rewriting user identities", () => {
  const encoded = encodeEnvelope(Schema, {
    type: "message",
    event: { id: "one" },
    data: { conversation: { id: "conversation" } },
    created: { at: 1000 },
    expires: { at: 2000 },
    audience: { user: { id: "user" }, account: { id: "account" } },
  });

  if (encoded.status !== "encoded") {
    throw encoded.error;
  }

  expect(decodeEnvelope(Schema, encoded.value)).toMatchObject({
    status: "valid",
    envelope: {
      created: { at: 1000 },
      audience: { user: { id: "user" }, account: { id: "account" } },
    },
    notification: { expires: { at: 2000 } },
  });
  expect(
    encodeEnvelope(Schema, {
      type: "message",
      event: { id: "one" },
      data: { conversation: { id: "x".repeat(PROTOCOL_LIMITS.bytes) } },
    }),
  ).toMatchObject({ status: "invalid", error: { operation: "encode.bytes" } });
  expect(
    encodeEnvelope(Schema, {
      type: "reminder",
      event: { id: "" },
      data: { at: "today" },
    }).status,
  ).toBe("invalid");
  expect(
    encodeEnvelope(Schema, {
      type: "message",
      event: { id: "one" },
      data: { conversation: { id: "conversation" } },
      audience: {},
    }).status,
  ).toBe("encoded");
});

test("schema exceptions are normalized and their private messages do not escape", () => {
  const validator: StandardSchema<string, string> = {
    "~standard": {
      version: 1,
      vendor: "test",
      validate: () => {
        throw new Error("private data");
      },
    },
  };

  const schema = { message: validator };

  const request = {
    type: "message",
    event: { id: "one" },
    data: "input",
  } satisfies Parameters<typeof encodeEnvelope<typeof schema>>[1];

  expect(encodeEnvelope(schema, request)).toMatchObject({
    status: "invalid",
    error: { code: "INVALID_PAYLOAD" },
  });
  expect(
    JSON.stringify(
      decodeEnvelope(schema, JSON.stringify({ v: 1, ...request })),
    ),
  ).not.toContain("private data");
});

test("native references reject malformed and cross-owner identifiers", () => {
  const owner = { namespace: "app", owner: "mock" };

  for (const id of [
    undefined,
    "remote",
    "chime:1:{",
    "chime:1:[]",
    'chime:1:["app","mock",3]',
    'chime:1:["other","mock","id"]',
    'chime:1:["app","expo","id"]',
    'chime:1:["app","mock","id","extra"]',
  ]) {
    expect(decodeNotificationRef(id, owner)).toBeNull();
  }
});

test("a type the schema does not declare is refused at encoding, inherited names included", () => {
  for (const type of ["other", "constructor", "__proto__"]) {
    expect(
      encodeEnvelope(Schema, {
        // @ts-expect-error Notification names are closed by the schema.
        type,
        event: { id: "one" },
        data: { conversation: { id: "one" } },
      }),
    ).toMatchObject({
      status: "invalid",
      error: { code: "INVALID_PAYLOAD", operation: "encode.type" },
    });
  }
});

test("an exception that is not a ChimeError is normalized and leaves no detail behind", () => {
  const anything: StandardSchema<JsonValue, JsonValue> = {
    "~standard": {
      version: 1,
      vendor: "test",
      validate: (input) => ({ value: input }),
    },
  };

  const schema = { deep: anything };

  const request: Parameters<typeof encodeEnvelope<typeof schema>>[1] = {
    type: "deep",
    event: { id: "one" },
    get data(): JsonValue {
      throw new Error("private data");
    },
  };

  const encoded = encodeEnvelope(schema, request);

  expect(encoded).toMatchObject({
    status: "invalid",
    error: { code: "INVALID_PAYLOAD", operation: "encode" },
  });
  expect(JSON.stringify(encoded)).not.toContain("private");

  const decoded = decodeEnvelope(schema, '{"v":1,"type":"deep"');

  expect(decoded).toMatchObject({
    status: "invalid",
    error: { code: "INVALID_PAYLOAD", operation: "decode" },
  });
  expect(JSON.stringify(decoded)).not.toContain("JSON");
});

test("a request cannot override the wire version", () => {
  expect(
    encodeEnvelope(Schema, {
      // @ts-expect-error The version belongs to the protocol, not to the sender.
      v: 2,
      type: "message",
      event: { id: "one" },
      data: { conversation: { id: "one" } },
    }),
  ).toMatchObject({
    status: "invalid",
    error: { code: "INVALID_PAYLOAD", operation: "encode.type" },
  });
});
