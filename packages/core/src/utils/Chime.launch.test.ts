import { createMockAdapter } from "src/mock/createMockAdapter";
import type { ExecutionContext } from "src/types/ExecutionContext";
import type { MockAdapter } from "src/types/MockAdapter";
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

type Visibility = ExecutionContext["visibility"];

const createApplication = (visibility: Visibility) => {
  const listeners = new Set<() => void>();
  let current = visibility;

  return {
    execution: {
      get: (): ExecutionContext => ({
        runtime: "application",
        visibility: current,
      }),
      subscribe: (listener: () => void) => {
        listeners.add(listener);

        return () => {
          listeners.delete(listener);
        };
      },
    },
    show: (next: Visibility) => {
      current = next;

      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
};

// Like React Native Firebase on Android: the press is given out once, and only while there is an activity.
const createLaunch = (mock: Pick<MockAdapter, "controls">) => {
  let waiting: NativeInteraction | null = null;

  const read = vi.fn(async () => {
    const launch = waiting;

    waiting = null;

    return launch;
  });

  mock.controls.initial = read;

  return {
    read,
    open: () => {
      waiting = press({ provenance: "initial" });
    },
  };
};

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

test("a launch press that answers after disposal is dropped, and the schema never sees it", async () => {
  const mock = createMockAdapter();
  const launch = createDeferred<NativeInteraction | null>();
  const heard: string[] = [];

  mock.controls.initial = () => launch.promise;

  const client = new Chime({
    adapter: mock.adapter,
    schema: {
      message: schema.message.refine(() => {
        heard.push("validated");

        return true;
      }),
    },
  });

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

test("a press that opens an app whose JavaScript was already running behind is read when the app comes to the front", async () => {
  const mock = createMockAdapter();
  const application = createApplication("background");
  const launch = createLaunch(mock);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: application.execution,
  });

  await client.start();
  await flushMicrotasks();

  expect(client.interactions.get()).toEqual([]);

  launch.open();
  application.show("active");
  await flushMicrotasks();

  expect(client.interactions.get()).toMatchObject([{ kind: "press" }]);

  application.show("background");
  application.show("active");
  await flushMicrotasks();

  expect(launch.read).toHaveBeenCalledTimes(2);
  client.dispose();
});

test("an app on its way to the front is not asked before it is there", async () => {
  const mock = createMockAdapter();
  const application = createApplication("background");
  const launch = createLaunch(mock);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: application.execution,
  });

  await client.start();
  await flushMicrotasks();

  // iOS goes through `inactive`, and hands the press over only at the end of the way.
  application.show("inactive");
  await flushMicrotasks();
  launch.open();
  application.show("active");
  await flushMicrotasks();

  expect(client.interactions.get()).toMatchObject([{ kind: "press" }]);
  expect(launch.read).toHaveBeenCalledTimes(2);
  client.dispose();
});

test("a press that opens an app after a headless start is read when the app comes to the front", async () => {
  const mock = createMockAdapter();
  const launch = createLaunch(mock);
  const listeners = new Set<() => void>();

  let current: ExecutionContext = {
    runtime: "headless",
    visibility: "unknown",
  };

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: {
      get: () => current,
      subscribe: (listener) => {
        listeners.add(listener);

        return () => {
          listeners.delete(listener);
        };
      },
    },
  });

  await client.start();
  await flushMicrotasks();
  launch.open();
  current = { runtime: "application", visibility: "active" };

  for (const listener of listeners) {
    listener();
  }

  await flushMicrotasks();

  expect(client.interactions.get()).toMatchObject([{ kind: "press" }]);
  client.dispose();
});

test("an app that comes to the front while the launch read is still open reads once more", async () => {
  const mock = createMockAdapter();
  const application = createApplication("background");
  const early = createDeferred<NativeInteraction | null>();

  mock.controls.initial = () => early.promise;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: application.execution,
  });

  await client.start();
  mock.controls.initial = () =>
    Promise.resolve(press({ provenance: "initial" }));
  application.show("active");
  await flushMicrotasks();

  expect(client.interactions.get()).toEqual([]);

  early.resolve(null);
  await flushMicrotasks();

  expect(client.interactions.get()).toHaveLength(1);
  client.dispose();
});

test("an app that was asked in front is not asked again when the read from behind finds nothing", async () => {
  const mock = createMockAdapter();
  const application = createApplication("background");
  const early = createDeferred<NativeInteraction | null>();
  const read = vi.fn(() => Promise.resolve<NativeInteraction | null>(null));

  mock.controls.initial = read;
  mock.controls.ready = () => Promise.reject(new Error("no channel"));

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: application.execution,
  });

  expect((await client.start()).status).toBe("failed");

  mock.controls.ready = () => Promise.resolve();
  read.mockReturnValueOnce(early.promise);
  await client.start();
  application.show("active");
  await flushMicrotasks();

  expect(read).toHaveBeenCalledTimes(3);

  early.resolve(null);
  await flushMicrotasks();

  expect(read).toHaveBeenCalledTimes(3);
  client.dispose();
});

test("the launch press is read again once and not at every return to the front", async () => {
  const mock = createMockAdapter();
  const application = createApplication("background");
  const launch = createLaunch(mock);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: application.execution,
  });

  await client.start();
  await flushMicrotasks();

  for (const visibility of [
    "inactive",
    "active",
    "background",
    "active",
    "inactive",
    "active",
  ] satisfies Visibility[]) {
    application.show(visibility);
    await flushMicrotasks();
  }

  expect(launch.read).toHaveBeenCalledTimes(2);
  client.dispose();
});

test("an app that is in front when it starts, or that found its launch press, reads it once", async () => {
  const front = createMockAdapter();
  const application = createApplication("active");
  const launch = createLaunch(front);

  const client = new Chime({
    adapter: front.adapter,
    schema,
    execution: application.execution,
  });

  await client.start();
  await flushMicrotasks();
  application.show("background");
  application.show("active");
  await flushMicrotasks();

  expect(launch.read).toHaveBeenCalledTimes(1);
  client.dispose();

  const behind = createMockAdapter();
  const opened = createApplication("background");
  const found = createLaunch(behind);

  found.open();

  const other = new Chime({
    adapter: behind.adapter,
    schema,
    execution: opened.execution,
  });

  await other.start();
  await flushMicrotasks();
  opened.show("active");
  await flushMicrotasks();

  expect(found.read).toHaveBeenCalledTimes(1);
  expect(other.interactions.get()).toHaveLength(1);
  other.dispose();
});

test("an app that a system dialog covers while it starts is in front, and reads its launch press once", async () => {
  const mock = createMockAdapter();
  const application = createApplication("inactive");
  const launch = createLaunch(mock);

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: application.execution,
  });

  await client.start();
  await flushMicrotasks();
  application.show("active");
  await flushMicrotasks();

  expect(launch.read).toHaveBeenCalledTimes(1);
  client.dispose();
});

test("a press that arrives live beside the second launch read is handled once", async () => {
  const mock = createMockAdapter();
  const application = createApplication("background");
  const launch = createLaunch(mock);

  const occurrence: NativeInteraction["occurrence"] = {
    id: "tray-1",
    confidence: "heuristic",
  };

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: application.execution,
  });

  await client.start();
  await flushMicrotasks();
  mock.controls.initial = () =>
    Promise.resolve(press({ provenance: "initial", occurrence }));
  application.show("active");
  await flushMicrotasks();
  mock.interaction(press({ occurrence }));

  expect(client.interactions.get()).toHaveLength(1);
  expect(launch.read).toHaveBeenCalledTimes(1);
  client.dispose();
});

test("a Chime that is disposed or whose start failed behind reads nothing when the app comes to the front", async () => {
  const mock = createMockAdapter();
  const application = createApplication("background");
  const launch = createLaunch(mock);

  mock.controls.ready = () => Promise.reject(new Error("no channel"));

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: application.execution,
  });

  await client.start();
  await flushMicrotasks();
  application.show("active");
  await flushMicrotasks();

  expect(launch.read).toHaveBeenCalledTimes(1);
  client.dispose();
  application.show("background");
  application.show("active");
  await flushMicrotasks();

  expect(launch.read).toHaveBeenCalledTimes(1);
});
