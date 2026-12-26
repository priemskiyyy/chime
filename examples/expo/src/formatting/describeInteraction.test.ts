import type { InteractionSummary } from "@priemskiyyy/chime";
import { expect, test } from "vitest";

import { describeInteraction } from "src/formatting/describeInteraction";

const summarize = (
  state: InteractionSummary["state"],
  reason: InteractionSummary["reason"],
): InteractionSummary => ({
  id: "interaction-1",
  type: "message",
  kind: "action",
  state,
  captured: { at: 0 },
  attempts: 1,
  reason,
});

test("a failed interaction says its handler threw, and an uncertain one that it may have taken effect", () => {
  expect(
    describeInteraction(summarize("failed", "HANDLER_FAILED")),
  ).toMatchObject({
    title: "Message action",
    status: {
      label: "Failed",
      detail:
        "The handler threw (HANDLER_FAILED). Retry once the cause is fixed, or discard it.",
    },
  });
  expect(
    describeInteraction(summarize("uncertain", "OUTCOME_UNKNOWN")).status,
  ).toMatchObject({
    label: "Outcome unknown",
    detail:
      "An attempt was abandoned and may have taken effect. Retry only if running it twice is safe.",
  });
});

test("a pending or handling interaction carries no cause", () => {
  expect(describeInteraction(summarize("pending", null)).status.label).toBe(
    "Waiting",
  );
  expect(describeInteraction(summarize("handling", null)).status.detail).toBe(
    "Relay's consumer is on attempt 1.",
  );
});
