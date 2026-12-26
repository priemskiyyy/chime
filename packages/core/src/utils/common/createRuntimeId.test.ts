import { expect, test } from "vitest";

import { createRuntimeId } from "src/utils/common/createRuntimeId";

test("a runtime id is a short lowercase token, and two differ", () => {
  const ids = new Set(Array.from({ length: 50 }, createRuntimeId));

  expect(ids.size).toBe(50);

  for (const id of ids) {
    expect(id).toMatch(/^[0-9a-z]+$/);
  }
});
