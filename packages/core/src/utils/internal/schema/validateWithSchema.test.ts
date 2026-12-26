import { expect, test } from "vitest";

import type { JsonValue } from "src/types/JsonValue";
import type { SchemaResult } from "src/types/SchemaResult";
import type { StandardSchema } from "src/types/StandardSchema";
import { validateWithSchema } from "src/utils/internal/schema/validateWithSchema";

const createSchema = (
  validate: StandardSchema<JsonValue, string>["~standard"]["validate"],
): StandardSchema<JsonValue, string> => ({
  "~standard": { version: 1, vendor: "test", validate },
});

test("a synchronous value is returned as it is", () => {
  expect(
    validateWithSchema(
      createSchema(() => ({ value: "ok" })),
      "input",
    ),
  ).toEqual({ status: "valid", value: "ok" });
});

test("issues, with or without a value, are an invalid payload", () => {
  const issues = [{ message: "private detail" }];

  const result = validateWithSchema(
    createSchema(() => ({ issues })),
    "input",
  );

  expect(result).toMatchObject({
    status: "invalid",
    error: { code: "INVALID_PAYLOAD", operation: "validate" },
  });
  expect(JSON.stringify(result)).not.toContain("private detail");
});

test("an explicit undefined list of issues is not a failure", () => {
  const result: SchemaResult<string> = { value: "ok", issues: undefined };

  expect(
    validateWithSchema(
      createSchema(() => result),
      "input",
    ),
  ).toEqual({ status: "valid", value: "ok" });
});

test("a result with neither a value nor issues is an invalid payload", () => {
  expect(
    validateWithSchema(
      // @ts-expect-error A Standard Schema result has a value or issues.
      createSchema(() => ({})),
      "input",
    ),
  ).toMatchObject({ status: "invalid", error: { code: "INVALID_PAYLOAD" } });
});

test("an exception is an invalid payload and its message stays private", () => {
  const result = validateWithSchema(
    createSchema(() => {
      throw new Error("private detail");
    }),
    "input",
  );

  expect(result).toMatchObject({
    status: "invalid",
    error: { code: "INVALID_PAYLOAD" },
  });
  expect(JSON.stringify(result)).not.toContain("private detail");
});

test("an eventual result is refused, and its late rejection is not left unhandled", async () => {
  const unhandled: unknown[] = [];

  const collect = (reason: unknown) => {
    unhandled.push(reason);
  };

  process.on("unhandledRejection", collect);

  const result = validateWithSchema(
    createSchema(() => Promise.reject(new Error("private detail"))),
    "input",
  );

  await new Promise((resolve) => setTimeout(resolve, 0));
  process.off("unhandledRejection", collect);

  expect(result).toMatchObject({
    status: "invalid",
    error: { code: "ASYNC_VALIDATION_UNSUPPORTED" },
  });
  expect(unhandled).toEqual([]);
});
