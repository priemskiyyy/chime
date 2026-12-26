import { expect, test } from "vitest";

import { createDeferred } from "src/utils/common/createDeferred";

test("a deferred settles from outside, with the first value it is given", async () => {
  const deferred = createDeferred<number>();

  deferred.resolve(1);
  deferred.resolve(2);

  expect(await deferred.promise).toBe(1);
});

test("a deferred stays pending until it is resolved", async () => {
  const deferred = createDeferred<string>();
  const states: string[] = [];

  deferred.promise.then((value) => states.push(value)).catch(() => {});
  await Promise.resolve();
  expect(states).toEqual([]);

  deferred.resolve("done");
  await deferred.promise;

  expect(states).toEqual(["done"]);
});

test("a deferred rejects from outside with the reason it is given", async () => {
  const deferred = createDeferred<number>();
  const reason = new Error("failed");

  deferred.reject(reason);

  await expect(deferred.promise).rejects.toBe(reason);
});
