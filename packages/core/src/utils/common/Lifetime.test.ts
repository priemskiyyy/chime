import { expect, test } from "vitest";

import { Lifetime } from "src/utils/common/Lifetime";

test("cleanup is reverse, idempotent and completes after a failure", () => {
  const calls: number[] = [];
  let errors = 0;

  const lifetime = new Lifetime(() => {
    errors += 1;
  });

  lifetime.add(() => {
    calls.push(1);
  });
  lifetime.add(() => {
    throw new Error("cleanup");
  });
  lifetime.add(() => {
    calls.push(3);
  });
  lifetime.dispose();
  lifetime.dispose();
  lifetime.add(() => {
    calls.push(4);
  });

  expect(calls).toEqual([3, 1, 4]);
  expect(errors).toBe(1);
  expect(lifetime.active).toBe(false);
});
