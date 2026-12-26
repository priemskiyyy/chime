import { expect, test, vi } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { AppStateLike } from "src/types/AppStateLike";
import { appState } from "src/utils/appState";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, press } from "src/utils/Chime.fixture";

const createFakeAppState = (initial: string) => {
  const listeners = new Set<(state: string) => void>();
  const remove = vi.fn();
  const read = vi.fn();
  let current = initial;

  const addEventListener = vi.fn(
    (_type: "change", listener: (state: string) => void) => {
      listeners.add(listener);

      return {
        remove: () => {
          remove();
          listeners.delete(listener);
        },
      };
    },
  );

  const sdk: AppStateLike = {
    get currentState() {
      read();

      return current;
    },
    addEventListener,
  };

  return {
    sdk,
    listeners,
    remove,
    read,
    addEventListener,
    change: (state: string) => {
      current = state;

      for (const listener of [...listeners]) {
        listener(state);
      }
    },
  };
};

test("nothing is read or listened to until someone subscribes", () => {
  const fake = createFakeAppState("active");
  const execution = appState({ sdk: fake.sdk });

  expect(fake.read).not.toHaveBeenCalled();
  expect(fake.addEventListener).not.toHaveBeenCalled();
  expect(execution.get()).toEqual({
    runtime: "application",
    visibility: "active",
  });
  expect(fake.addEventListener).not.toHaveBeenCalled();
});

test("the three states React Native reports map to their visibility, and any other state is unknown", () => {
  const fake = createFakeAppState("active");
  const execution = appState({ sdk: fake.sdk });
  const states = new Map<string, string>();

  execution.subscribe(() => {});

  for (const state of [
    "active",
    "inactive",
    "background",
    "extension",
    "unknown",
    "",
  ]) {
    fake.change(state);
    states.set(state, execution.get().visibility);
  }

  expect(Object.fromEntries(states)).toEqual({
    active: "active",
    inactive: "inactive",
    background: "background",
    extension: "unknown",
    unknown: "unknown",
    "": "unknown",
  });
  expect(execution.get()).toMatchObject({ runtime: "application" });
});

test("the snapshot is frozen and the same object until the visibility changes", () => {
  const fake = createFakeAppState("active");
  const execution = appState({ sdk: fake.sdk });
  const listener = vi.fn();

  execution.subscribe(listener);

  const first = execution.get();

  expect(Object.isFrozen(first)).toBe(true);
  expect(execution.get()).toBe(first);

  fake.change("active");
  expect(execution.get()).toBe(first);
  expect(listener).not.toHaveBeenCalled();

  fake.change("background");
  expect(execution.get()).not.toBe(first);
  expect(execution.get()).toMatchObject({ visibility: "background" });
  expect(listener).toHaveBeenCalledTimes(1);

  const second = execution.get();

  fake.change("extension");
  fake.change("unknown");
  expect(execution.get()).toMatchObject({ visibility: "unknown" });
  expect(listener).toHaveBeenCalledTimes(2);
  expect(execution.get()).not.toBe(second);
});

test("it listens once for any number of subscribers and stops when the last one leaves", () => {
  const fake = createFakeAppState("active");
  const execution = appState({ sdk: fake.sdk });
  const first = vi.fn();
  const second = vi.fn();

  const stopFirst = execution.subscribe(first);
  const stopSecond = execution.subscribe(second);

  expect(fake.addEventListener).toHaveBeenCalledTimes(1);
  expect(fake.addEventListener).toHaveBeenCalledWith(
    "change",
    expect.any(Function),
  );

  fake.change("inactive");
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);

  stopFirst();
  stopFirst();
  expect(fake.remove).not.toHaveBeenCalled();
  fake.change("active");
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(2);

  stopSecond();
  expect(fake.remove).toHaveBeenCalledTimes(1);
  expect(fake.listeners.size).toBe(0);

  execution.subscribe(() => {});
  expect(fake.addEventListener).toHaveBeenCalledTimes(2);
});

test("an unsubscribed observable reads the SDK again, so it is never stale", () => {
  const fake = createFakeAppState("active");
  const execution = appState({ sdk: fake.sdk });
  const stop = execution.subscribe(() => {});

  expect(execution.get().visibility).toBe("active");
  stop();
  fake.change("background");
  expect(execution.get().visibility).toBe("background");
});

test("a Chime follows the app coming to the front, and a consumer runs only then", async () => {
  const fake = createFakeAppState("background");
  const mock = createMockAdapter();

  const client = new Chime({
    adapter: mock.adapter,
    schema: {
      message: z.object({ conversation: z.object({ id: z.string() }) }),
    },
    execution: appState({ sdk: fake.sdk }),
  });

  const handled: string[] = [];

  client.interactions.consume(
    (interaction) => {
      handled.push(interaction.type);
    },
    { ready: true },
  );
  expect(fake.addEventListener).not.toHaveBeenCalled();

  await client.start();
  expect(fake.listeners.size).toBe(1);

  mock.interaction(press());
  await flushMicrotasks();
  expect(handled).toEqual([]);
  expect(client.interactions.get()).toHaveLength(1);

  fake.change("active");
  await flushMicrotasks();
  expect(handled).toEqual(["message"]);
  expect(client.interactions.get()).toEqual([]);

  client.dispose();
  expect(fake.listeners.size).toBe(0);
});
