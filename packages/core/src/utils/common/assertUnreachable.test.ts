import { assertUnreachable } from "src/utils/common/assertUnreachable";
import { expect, test } from "vitest";

test("an unhandled variant throws and names itself", () => {
  // @ts-expect-error Only a value narrowed to never is accepted.
  expect(() => assertUnreachable("surprise")).toThrow(
    "Unreachable variant: surprise",
  );
});
