import { expect, test } from "vitest";
import { z } from "zod";

import { notification } from "src/utils/notification";
import { getAction } from "src/utils/internal/schema/getAction";

const schema = {
  message: notification({
    schema: z.string(),
    actions: { reply: { title: "Reply", execution: "foreground" } },
  }),
  plain: z.string(),
  bare: notification({ schema: z.string() }),
};

test("a declared action is found by its notification and name", () => {
  expect(getAction(schema, "message", "reply")).toEqual({
    title: "Reply",
    execution: "foreground",
  });
});

test("everything undeclared is absent, inherited names included", () => {
  for (const [type, name] of [
    ["missing", "reply"],
    ["message", "missing"],
    ["message", "constructor"],
    ["message", "__proto__"],
    ["plain", "reply"],
    ["bare", "reply"],
    ["constructor", "reply"],
  ]) {
    expect(getAction(schema, type ?? "", name ?? "")).toBeUndefined();
  }
});
