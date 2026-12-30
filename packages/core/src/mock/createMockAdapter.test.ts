import { createMock } from "src/mock/createMock";
import { createMockAdapter } from "src/mock/createMockAdapter";
import type { ForegroundDecision } from "src/types/ForegroundDecision";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, observation, press } from "src/utils/Chime.fixture";
import { ChimeError } from "src/utils/ChimeError";
import { notification } from "src/utils/notification";
import { expect, test } from "vitest";
import { z } from "zod";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

const typed = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      read: { title: "Read", execution: "background" },
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string().transform((text) => text.length),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
  reminder: z.string().min(3),
};

const data = { conversation: { id: "c1" } };

const context = { ready: true };

test("a callback cannot be delivered before the runtime has attached, and the error names the call", () => {
  const mock = createMockAdapter({ schema: typed });

  const deliveries: Record<string, () => unknown> = {
    "mock.receive": () => mock.receive(observation()),
    "mock.press": () => mock.press({ type: "message", data }),
    "mock.act": () =>
      mock.act({ type: "message", data, action: "reply", input: "hi" }),
    "mock.fire": () => mock.fire("break"),
    "mock.interaction": () => mock.interaction(press()),
    "mock.foreground": () => mock.foreground(observation()),
    "mock.background": () => mock.background(observation()),
    "mock.rotate": () =>
      mock.rotate({
        endpoints: [],
        freshness: "current",
        subscription: "unknown",
      }),
  };

  for (const [operation, deliver] of Object.entries(deliveries)) {
    let thrown: unknown = null;

    try {
      deliver();
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ChimeError);
    expect(thrown).toMatchObject({
      code: "RUNTIME_NOT_STARTED",
      operation,
    });
  }
});

test("the mock counts what the runtime does to it and remembers what it was asked to present", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  await client.push.register();
  await client.push.refresh();
  await client.permissions.request();
  await client.display({
    id: "one",
    type: "message",
    data: { conversation: { id: "a" } },
    content: { title: "Hello" },
  });
  client.dispose();

  expect(mock.calls).toEqual({
    acquire: 1,
    dispose: 1,
    permission: 1,
    registration: 1,
    background: 0,
  });
  expect(mock.submissions).toHaveLength(1);
  expect(mock.raw.sinks).toHaveLength(1);
});

test("its descriptor declares every operation it implements", () => {
  const { adapter } = createMockAdapter();

  expect(adapter.descriptor.id).toBe("mock");
  expect(adapter.descriptor.operations).toContain("background");
  expect(Object.isFrozen(adapter.descriptor)).toBe(true);
});

test("a registered consumer fires without any execution supplied, because the mock reports none", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const handled: string[] = [];

  client.interactions.consume((interaction) => {
    handled.push(interaction.type);
  }, context);
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(handled).toEqual(["message"]);
  expect(client.interactions.get()).toEqual([]);
});

test("a typed push is encoded with the real protocol and decoded as a production push would be", async () => {
  const mock = createMockAdapter({ schema: typed });
  const client = new Chime({ adapter: mock.adapter, schema: typed });
  const received: [string, unknown, object][] = [];

  client.events.on("received", ({ notification: pushed, origin }) => {
    received.push([origin, pushed.data, pushed.content]);
  });
  await client.start();
  mock.receive({
    type: "message",
    data,
    content: { title: "New message", body: "Hello" },
  });
  mock.receive({ type: "message", data });
  await flushMicrotasks();

  expect(received).toEqual([
    ["remote", data, { title: "New message", body: "Hello" }],
    ["remote", data, {}],
  ]);
});

test("a typed push asks the foreground policy and returns what it decided", async () => {
  const mock = createMockAdapter({ schema: typed });
  const asked: string[] = [];
  let decision: ForegroundDecision = { action: "delegate" };

  const client = new Chime({
    adapter: mock.adapter,
    schema: typed,
    foreground: (pushed) => {
      asked.push(pushed.type);

      return decision;
    },
  });

  await client.start();

  expect(mock.receive({ type: "message", data })).toBe("delegate-original");

  decision = { action: "present" };

  expect(mock.receive({ type: "message", data })).toBe("permit-original");

  decision = { action: "suppress" };

  expect(mock.receive({ type: "message", data })).toBe("suppress-original");
  expect(asked).toEqual(["message", "message", "message"]);
  client.dispose();
});

test("a data-only push is presented from the policy's content, and a raw observation returns its resolution too", async () => {
  const mock = createMockAdapter({ schema: typed });

  const client = new Chime({
    adapter: mock.adapter,
    schema: typed,
    foreground: () => ({ action: "present", content: { title: "Heads up" } }),
  });

  await client.start();

  expect(
    mock.receive({
      type: "message",
      data,
      presentation: "application-controlled",
    }),
  ).toBe("permit-original");
  await flushMicrotasks();

  expect(mock.submissions).toMatchObject([{ content: { title: "Heads up" } }]);
  expect(
    mock.receive(
      observation({
        occurrence: { id: "raw-occurrence", confidence: "native" },
        presentation: "application-controlled",
      }),
    ),
  ).toBe("permit-original");
  client.dispose();
});

test("a push without a policy is delegated, and one after disposal is suppressed", async () => {
  const mock = createMockAdapter({ schema: typed });
  const client = new Chime({ adapter: mock.adapter, schema: typed });

  await client.start();

  expect(mock.receive({ type: "message", data })).toBe("delegate-original");
  client.dispose();
  expect(mock.receive({ type: "message", data })).toBe("suppress-original");
});

test("a push the schema refuses throws the protocol's own error instead of being dropped", async () => {
  const mock = createMockAdapter({ schema: typed });
  const client = new Chime({ adapter: mock.adapter, schema: typed });

  await client.start();

  let thrown: unknown = null;

  try {
    mock.receive({ type: "reminder", data: "x" });
  } catch (error) {
    thrown = error;
  }

  expect(thrown).toBeInstanceOf(ChimeError);
  expect(thrown).toMatchObject({ code: "INVALID_PAYLOAD" });
});

test("a press and an action reach the consumer typed, and the same press twice is two occurrences", async () => {
  const mock = createMockAdapter({ schema: typed });
  const client = new Chime({ adapter: mock.adapter, schema: typed });
  const handled: [string, string | null, unknown][] = [];

  client.interactions.consume((interaction) => {
    handled.push([interaction.type, interaction.action, interaction.input]);
  }, context);
  await client.start();
  mock.press({ type: "message", data });
  await flushMicrotasks();
  mock.press({ type: "message", data });
  await flushMicrotasks();
  mock.act({ type: "message", data, action: "reply", input: "On my way" });
  await flushMicrotasks();

  expect(handled).toEqual([
    ["message", null, undefined],
    ["message", null, undefined],
    ["message", "reply", 9],
  ]);
});

test("a press on a new mock is a new press, also for who stored the ones of the last launch", async () => {
  const seen: (string | undefined)[] = [];
  const events: string[] = [];

  const launch = async () => {
    const mock = createMockAdapter({ schema: typed });
    const client = new Chime({ adapter: mock.adapter, schema: typed });

    client.interactions.consume(({ event }, { idempotency }) => {
      seen.push(idempotency?.key);
      events.push(event.id);
    }, context);
    await client.start();
    mock.press({ type: "message", data });
    await flushMicrotasks();
    client.dispose();
  };

  await launch();
  await launch();

  expect(seen).toEqual([expect.any(String), expect.any(String)]);
  expect(new Set(seen).size).toBe(2);
  expect(new Set(events).size).toBe(2);
});

test("a background action goes to the background handler, not the consumer", async () => {
  const mock = createMockAdapter({ schema: typed });
  const client = new Chime({ adapter: mock.adapter, schema: typed });
  const background: string[] = [];
  const foreground: string[] = [];

  client.interactions.consume((interaction) => {
    foreground.push(interaction.type);
  }, context);
  await client.registerBackgroundHandler((event) => {
    if (event.kind === "action") {
      background.push(event.interaction.action);
    }
  });
  await client.start();
  mock.act({ type: "message", data, action: "read" });
  await flushMicrotasks();

  expect(background).toEqual(["read"]);
  expect(foreground).toEqual([]);
});

test("a typed helper called through untyped JavaScript without a schema says what is missing", async () => {
  const mock = createMock();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  expect(() =>
    // @ts-expect-error Without a schema the typed shapes accept nothing.
    mock.press({ type: "message", data }),
  ).toThrow(
    expect.objectContaining({
      code: "INVALID_CONFIGURATION",
      message:
        "createMockAdapter needs a schema to simulate a notification by type and data. (mock.encode)",
    }),
  );
});

test("firing a scheduled notification moves it to displayed and raises the local observation the OS would", async () => {
  const mock = createMockAdapter({ schema: typed });
  const client = new Chime({ adapter: mock.adapter, schema: typed });
  const received: [string, string | undefined][] = [];

  client.events.on("received", ({ notification: fired, origin }) => {
    received.push([origin, fired.ref?.id]);
  });
  await client.start();
  await client.schedule({
    id: "break",
    type: "reminder",
    data: "break",
    content: { title: "Take a break" },
    trigger: {
      at: Date.now() + 60_000,
    },
  });

  expect(await client.scheduled.list()).toMatchObject({
    value: { refs: [{ id: "break" }] },
  });
  expect(await client.displayed.list()).toMatchObject({ value: { refs: [] } });
  expect(mock.fire("break")).toBe("permit-original");
  await flushMicrotasks();

  expect(await client.scheduled.list()).toMatchObject({ value: { refs: [] } });
  expect(await client.displayed.list()).toMatchObject({
    value: { refs: [{ id: "break" }] },
  });
  expect(received).toEqual([["local", "break"]]);
});

test("firing takes a reference as well as an id, and an unknown one is not current", async () => {
  const mock = createMockAdapter({ schema: typed });
  const client = new Chime({ adapter: mock.adapter, schema: typed });

  await client.start();

  const result = await client.schedule({
    id: "break",
    type: "reminder",
    data: "break",
    content: { title: "Take a break" },
    trigger: {
      at: Date.now() + 60_000,
    },
  });

  if (result.status !== "submitted") {
    throw result.status === "failed" ? result.error : new Error(result.status);
  }

  expect(() => mock.fire("missing")).toThrow(
    expect.objectContaining({ code: "NOT_CURRENT", operation: "mock.fire" }),
  );
  expect(mock.fire(result.ref)).toBe("permit-original");
  expect(() => mock.fire(result.ref)).toThrow(
    expect.objectContaining({ code: "NOT_CURRENT" }),
  );
});

test("a scheduled notification fired after disposal is suppressed and never displayed", async () => {
  const mock = createMockAdapter({ schema: typed });
  const client = new Chime({ adapter: mock.adapter, schema: typed });

  await client.start();
  await client.schedule({
    id: "break",
    type: "reminder",
    data: "break",
    content: { title: "Take a break" },
    trigger: {
      at: Date.now() + 60_000,
    },
  });
  client.dispose();

  expect(mock.fire("break")).toBe("suppress-original");
});

test("the permission starts authorized, reads without a prompt, and counts only requests", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  expect(await client.permissions.refresh()).toMatchObject({
    status: "ready",
    authorization: "authorized",
    canAsk: "no",
    settings: { alert: "enabled", sound: "enabled", badge: "enabled" },
  });
  expect(mock.calls.permission).toBe(0);
  client.dispose();
});

test("a person who has not answered yet is asked once, and the answer is what the mock was told", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  mock.permission.set("not-determined");
  await client.start();

  expect(client.permissions.get()).toMatchObject({
    authorization: "not-determined",
    canAsk: "yes",
  });

  expect(await client.permissions.request()).toMatchObject({
    authorization: "authorized",
    canAsk: "no",
    settings: { alert: "enabled" },
  });
  expect(mock.calls.permission).toBe(1);
  client.dispose();
});

test("answer chooses what the person says at the next prompt, and a denial is never asked again", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  mock.permission.set("not-determined");
  mock.permission.answer("denied");
  await client.start();

  expect(await client.permissions.request()).toMatchObject({
    authorization: "denied",
    canAsk: "no",
    settings: { alert: "disabled", sound: "disabled", badge: "disabled" },
  });

  mock.permission.answer("authorized");

  expect(await client.permissions.request()).toMatchObject({
    authorization: "denied",
    canAsk: "no",
  });
  client.dispose();
});

test("set changes what the next read sees, as if the person used Settings", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  const request = {
    id: "one",
    type: "message",
    data: { conversation: { id: "a" } },
    content: { title: "Hello" },
  } satisfies Parameters<(typeof client)["display"]>[0];

  await client.start();
  await flushMicrotasks();

  mock.permission.set("denied");

  expect(client.permissions.get().authorization).toBe("authorized");
  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "denied",
    canAsk: "no",
  });
  expect(await client.display(request)).toMatchObject({
    status: "failed",
    error: { code: "PERMISSION_REQUIRED" },
  });
  expect(mock.submissions).toEqual([]);

  mock.permission.set("provisional");

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "provisional",
    canAsk: "no",
  });
  expect(await client.display(request)).toMatchObject({ status: "submitted" });
  client.dispose();
});

test("controls.permission stays the low-level override of everything the mock answers", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });

  mock.permission.set("denied");
  mock.controls.permission = () =>
    Promise.resolve({
      authorization: "provisional",
      canAsk: "unknown",
      settings: { alert: "unknown", sound: "unknown", badge: "unknown" },
    });
  await client.start();

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "provisional",
    canAsk: "unknown",
  });
  client.dispose();
});
