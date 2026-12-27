import { getEntry } from "src/utils/internal/schema/getEntry";
import { expect, test } from "vitest";
import { z } from "zod";

test("only a name the schema owns resolves to its entry", () => {
  const entry = z.string();
  const schema = { reminder: entry };

  expect(getEntry(schema, "reminder")).toBe(entry);
  expect(getEntry(schema, "other")).toBeUndefined();
  expect(getEntry(schema, "constructor")).toBeUndefined();
  expect(getEntry(schema, "toString")).toBeUndefined();
});
