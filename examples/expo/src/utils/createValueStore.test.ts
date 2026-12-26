import { expect, test, vi } from "vitest";

import { createValueStore } from "src/utils/createValueStore";

test("a store reads its latest value and tells each subscriber once per change", () => {
  const store = createValueStore(1);
  const first = vi.fn();
  const second = vi.fn();

  store.subscribe(first);
  store.subscribe(second);
  store.set(2);

  expect(store.get()).toBe(2);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(1);
});

test("an unsubscribed listener hears nothing more", () => {
  const store = createValueStore("a");
  const listener = vi.fn();
  const stop = store.subscribe(listener);

  stop();
  store.set("b");

  expect(listener).not.toHaveBeenCalled();
});

test("a listener that unsubscribes while being told does not skip another", () => {
  const store = createValueStore(0);
  const heard: string[] = [];

  const stop = store.subscribe(() => {
    heard.push("first");
    stop();
  });

  store.subscribe(() => {
    heard.push("second");
  });
  store.set(1);

  expect(heard).toEqual(["first", "second"]);
});
