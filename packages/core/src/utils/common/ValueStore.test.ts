import { expect, test } from "vitest";

import { ValueStore } from "src/utils/common/ValueStore";

test("subscriptions have independent slots and removed listeners do not run", () => {
  const values: number[] = [];
  const store = new ValueStore(0, () => undefined);

  const listener = () => {
    values.push(store.get());
  };

  const dispose = store.subscribe(listener);

  store.subscribe(listener);
  dispose();
  store.set(1);
  store.set(1);

  expect(values).toEqual([1]);
  expect(store.get()).toBe(1);

  store.close();
  store.set(2);
  store.subscribe(listener)();

  expect(store.get()).toBe(1);
});

test("a reentrant store update prevents stale notifications", () => {
  const values: number[] = [];
  const store = new ValueStore(0, () => undefined);

  store.subscribe(() => {
    if (store.get() === 1) {
      store.set(2);
    }
  });
  store.subscribe(() => {
    values.push(store.get());
  });
  store.set(1);

  expect(values).toEqual([2]);
});

test("a listener removed by an earlier listener is skipped for that change", () => {
  const calls: string[] = [];
  const store = new ValueStore(0, () => {});

  let removeSecond = () => {};

  store.subscribe(() => {
    calls.push("first");
    removeSecond();
  });
  removeSecond = store.subscribe(() => {
    calls.push("second");
  });
  store.set(1);

  expect(calls).toEqual(["first"]);
});

test("a listener that throws is reported and does not stop the others", () => {
  const calls: string[] = [];
  let reported = 0;

  const store = new ValueStore(0, () => {
    reported += 1;
  });

  store.subscribe(() => {
    throw new Error("secret");
  });
  store.subscribe(() => {
    calls.push("second");
  });
  store.set(1);

  expect(reported).toBe(1);
  expect(calls).toEqual(["second"]);
});

test("a listener whose promise rejects is reported", async () => {
  let reported = 0;

  const store = new ValueStore(0, () => {
    reported += 1;
  });

  const listener: () => unknown = () => Promise.reject(new Error("secret"));

  store.subscribe(listener);
  store.set(1);
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(reported).toBe(1);
});
