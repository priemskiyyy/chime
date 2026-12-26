import { expect, test } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { MockAdapter } from "src/types/MockAdapter";
import type { ObservableValue } from "src/types/ObservableValue";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, press } from "src/utils/Chime.fixture";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

test("a subscriber that throws is isolated from the others on every observable, and only counted", async () => {
  const scenarios: Array<
    [
      string,
      (
        client: Chime<typeof schema, MockAdapter["adapter"]>,
      ) => ObservableValue<unknown>,
      (
        client: Chime<typeof schema, MockAdapter["adapter"]>,
        mock: MockAdapter,
      ) => Promise<void>,
    ]
  > = [
    [
      "status",
      (client) => client.status,
      async (client) => {
        await client.start();
      },
    ],
    [
      "permissions",
      (client) => client.permissions,
      async (client) => {
        await client.start();
      },
    ],
    [
      "push",
      (client) => client.push,
      async (client) => {
        await client.start();
        await client.push.register();
      },
    ],
    [
      "interactions",
      (client) => client.interactions,
      async (client, mock) => {
        await client.start();
        mock.interaction(press());
      },
    ],
    [
      "badge",
      (client) => client.badge,
      async (client) => {
        await client.start();
        await client.badge.set(1);
      },
    ],
  ];

  for (const [name, select, act] of scenarios) {
    const mock = createMockAdapter();

    const client = new Chime({
      adapter: mock.adapter,
      schema,
      diagnostics: { history: 100 },
    });

    const observable = select(client);
    let heard = 0;

    observable.subscribe(() => {
      throw new Error("secret token");
    });
    observable.subscribe(() => {
      heard += 1;
    });
    await act(client, mock);
    await flushMicrotasks();

    const codes = client.diagnostics.get().history.map((entry) => entry.code);

    expect(heard, name).toBeGreaterThan(0);
    expect(codes, name).toContain("observer.failed");
    expect(JSON.stringify(client.diagnostics.get()), name).not.toMatch(
      /secret/i,
    );
    client.dispose();
  }
});

test("a diagnostics observer that throws or rejects never feeds back into the diagnostics", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 10 },
  });

  const codes: string[] = [];

  client.diagnostics.on(() => {
    throw new Error("secret token");
  });
  client.diagnostics.on(async (entry) => {
    await Promise.resolve();
    codes.push(entry.code);
  });
  await client.start();
  await client.display({
    id: "one",
    type: "message",
    data: { conversation: { id: "a" } },
    content: { title: "Hello" },
  });
  await flushMicrotasks();

  expect(codes).toContain("operation.submitted");
  expect(codes).not.toContain("observer.failed");
  client.dispose();
});

test("an event carries what happened and the SDK's own event, and no counter, clock or source", async () => {
  const mock = createMockAdapter({ schema });
  const client = new Chime({ adapter: mock.adapter, schema });
  const data = { conversation: { id: "a" } };
  const received: object[] = [];
  const pressed: object[] = [];

  client.events.on("received", (event) => {
    received.push(event);
  });
  client.events.on("interaction", (event) => {
    pressed.push(event);
  });
  await client.start();
  mock.receive({ type: "message", data });
  mock.press({ type: "message", data });
  await flushMicrotasks();

  expect(Object.keys(received[0] ?? {}).sort()).toEqual([
    "execution",
    "native",
    "notification",
    "origin",
  ]);
  expect(Object.keys(pressed[0] ?? {}).sort()).toEqual([
    "interaction",
    "native",
  ]);
  client.dispose();
});

test("the status and a diagnostic entry carry no generation", async () => {
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 10 },
  });

  expect(client.status.get()).toEqual({ state: "idle", error: null });
  await client.start();
  expect(client.status.get()).toEqual({ state: "active", error: null });
  await client.display({
    id: "one",
    type: "message",
    data: { conversation: { id: "a" } },
    content: { title: "Hello" },
  });

  const [entry] = client.diagnostics.get().history;

  expect(Object.keys(entry ?? {}).sort()).toEqual([
    "code",
    "sequence",
    "timestamp",
  ]);
  client.dispose();
  expect(client.status.get()).toEqual({ state: "disposed", error: null });
});
