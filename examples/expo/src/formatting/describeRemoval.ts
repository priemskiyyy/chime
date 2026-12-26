import type { SubmissionResult } from "@priemskiyyy/chime";

import { describeResult } from "src/formatting/describeResult";
import { formatCount } from "src/formatting/formatCount";
import type { Status } from "src/types/Status";

/** Dismissing every shown notification, or cancelling every scheduled one, as one line: the first problem, or how many were removed. */
export const describeRemoval = (
  results: SubmissionResult[],
  noun: "shown" | "scheduled",
): Status => {
  if (results.length === 0) {
    return {
      label: `Nothing ${noun}`,
      tone: "neutral",
      detail: "Chime lists no notification of its own to remove.",
    };
  }

  const problem = results.find(({ status }) => status !== "submitted");

  if (problem !== undefined) {
    return describeResult(problem);
  }

  return {
    label: `Removed ${formatCount(results.length, "notification")}`,
    tone: "positive",
    detail:
      "The native API accepted the removal. Read the list for what is left.",
  };
};
