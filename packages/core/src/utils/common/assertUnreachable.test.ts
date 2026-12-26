import { expect, test } from "vitest";

import { assertUnreachable } from "src/utils/common/assertUnreachable";

test("an unhandled variant throws and names itself", () => {
  // @ts-expect-error Only a value narrowed to never is accepted.
  expect(() => assertUnreachable("surprise")).toThrow(
    "Unreachable variant: surprise",
  );
});
