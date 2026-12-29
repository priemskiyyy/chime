import { ChimeError } from "@priemskiyyy/chime";
import { describeEvent } from "src/formatting/describeEvent";
import { expect, test } from "vitest";

test("a received notification names its type, its text and its source", () => {
  expect(
    describeEvent({
      name: "received",
      event: {
        notification: {
          type: "message",
          data: { conversation: { id: "design" } },
          event: { id: "event-1" },
          content: { title: "Ada in #design" },
          ref: null,
          expires: null,
          created: null,
          audience: null,
        },
        native: {},
        execution: { phase: "foreground", interaction: "available" },
        delivery: "foreground",
        origin: "remote",
      },
    }),
  ).toEqual({
    tone: "info",
    line: 'Message "Ada in #design" arrived from a push while the app was in front',
  });
});

test("a typed reply, an unrecognized push and an error each become a line", () => {
  expect(
    describeEvent({
      name: "unrecognized",
      event: { reason: "missing-envelope" },
    }).line,
  ).toBe("Left a notification to the OS: it carries no Chime data");
  expect(
    describeEvent({
      name: "error",
      event: {
        error: new ChimeError({ code: "NATIVE_REJECTION", operation: "test" }),
      },
    }).line,
  ).toContain("Error: The native SDK rejected or failed the operation.");
});
