import { createMockAdapter } from "src/mock/createMockAdapter";
import type { NativeInteraction } from "src/types/NativeInteraction";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, press } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

afterEach(() => vi.useRealTimers());

test("a launch press that answers after the start has failed waits for the next start", async () => {
  const mock = createMockAdapter();
  const launch = createDeferred<NativeInteraction | null>();
  const handled: string[] = [];

  mock.controls.initial = () => launch.promise;
  mock.controls.ready = () => Promise.reject(new Error("no channel"));

  const client = new Chime({ adapter: mock.adapter, schema });

  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.kind);
    },
    { ready: true },
  );

  expect((await client.start()).status).toBe("failed");

  launch.resolve(press());
  await flushMicrotasks();

  expect(handled).toEqual([]);

  mock.controls.initial = () => Promise.resolve(null);
  mock.controls.ready = () => Promise.resolve();
  await client.start();
  await flushMicrotasks();

  expect(handled).toEqual(["press"]);
  client.dispose();
});

test("a launch press that the SDK hands out again at the next start is handled once", async () => {
  const mock = createMockAdapter();
  const first = createDeferred<NativeInteraction | null>();

  mock.controls.initial = () => first.promise;
  mock.controls.ready = () => Promise.reject(new Error("no channel"));

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();
  mock.controls.initial = () =>
    Promise.resolve(press({ provenance: "initial" }));
  mock.controls.ready = () => Promise.resolve();
  await client.start();
  first.resolve(press({ provenance: "initial" }));
  await flushMicrotasks();

  expect(client.interactions.get()).toHaveLength(1);
  client.dispose();
});

test("a launch press that takes longer than ten seconds is reported as late and still admitted", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter();
  const launch = createDeferred<NativeInteraction | null>();

  mock.controls.initial = () => launch.promise;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 5 },
  });

  await client.start();
  await vi.advanceTimersByTimeAsync(10_000);

  expect(client.diagnostics.get().history.map(({ code }) => code)).toEqual([
    "initial.failed",
  ]);

  launch.resolve(press());
  await flushMicrotasks();

  expect(client.interactions.get()).toMatchObject([{ state: "pending" }]);
  client.dispose();
});

test("a launch press that answers after disposal is dropped", async () => {
  const mock = createMockAdapter();
  const launch = createDeferred<NativeInteraction | null>();
  const heard: string[] = [];

  mock.controls.initial = () => launch.promise;

  const client = new Chime({ adapter: mock.adapter, schema });

  client.events.on("interaction", () => {
    heard.push("interaction");
  });
  await client.start();
  client.dispose();
  launch.resolve(press());
  await flushMicrotasks();

  expect(heard).toEqual([]);
  expect(client.interactions.get()).toEqual([]);
});
