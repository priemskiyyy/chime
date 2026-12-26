import { expect, test } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { MockAdapter } from "src/types/MockAdapter";
import { Chime } from "src/utils/Chime";
import type { ChimeError } from "src/utils/ChimeError";
import { flushMicrotasks, observation, press } from "src/utils/Chime.fixture";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

const request = {
  id: "one",
  type: "message",
  data: { conversation: { id: "a" } },
  content: { title: "Hello" },
} satisfies Parameters<
  Chime<typeof schema, MockAdapter["adapter"]>["display"]
>[0];

const expectRedacted = (error: ChimeError) => {
  expect(error).toBeInstanceOf(Error);
  expect(error.message).not.toMatch(/secret|token/i);
  expect(error.stack ?? "").not.toMatch(/secret/i);
  expect("cause" in error).toBe(false);
};

test("a native display rejection carries a code and an operation, never the SDK's words", async () => {
  const mock = createMockAdapter();

  mock.controls.display = () => Promise.reject(new Error("secret token"));

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  const result = await client.display(request);

  if (result.status !== "failed") {
    throw new Error("A rejected submission is a definitive failure.");
  }

  expect(result.error).toMatchObject({
    code: "NATIVE_REJECTION",
    operation: "native.submit",
    outcome: "unknown",
  });
  expectRedacted(result.error);
  client.dispose();
});

test("a consumer that throws parks the interaction with a code and nothing else", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 10 },
  });

  client.interactions.consume(
    () => {
      throw new Error("secret token");
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(client.interactions.get()[0]).toMatchObject({
    state: "failed",
    reason: "HANDLER_FAILED",
  });
  expect(JSON.stringify(client.interactions.get())).not.toMatch(/secret/i);
  expect(JSON.stringify(client.diagnostics.get())).not.toMatch(/secret/i);
  client.dispose();
});

test("a background handler that throws reaches the error event as a code only", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const errors: ChimeError[] = [];

  client.events.on("error", ({ error }) => {
    errors.push(error);
  });
  await client.registerBackgroundHandler(() => {
    throw new Error("secret token");
  });
  await mock.background(observation());

  expect(errors).toHaveLength(1);
  expect(errors[0]).toMatchObject({ code: "NATIVE_REJECTION" });

  for (const error of errors) {
    expectRedacted(error);
  }

  client.dispose();
});

test("an observer that throws is counted by code, and its words go nowhere", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 10 },
  });

  client.events.on("received", () => {
    throw new Error("secret token");
  });
  client.events.on("received", async () => {
    await Promise.resolve();
    throw new Error("secret token");
  });
  await client.start();
  mock.receive(observation());
  await flushMicrotasks();

  const codes = client.diagnostics.get().history.map((entry) => entry.code);

  expect(codes.filter((code) => code === "observer.failed")).toHaveLength(2);
  expect(JSON.stringify(client.diagnostics.get())).not.toMatch(/secret/i);
  client.dispose();
});
