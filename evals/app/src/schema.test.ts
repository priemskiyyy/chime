import { schema } from "src/schema";
import { expect, test } from "vitest";

test("a message names its conversation", () => {
  expect(schema.message.safeParse({ conversationId: "1" }).success).toBe(true);
});
