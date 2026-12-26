import type { SubmissionResult } from "src/types/SubmissionResult";
import type { Outcome } from "src/world/types/Outcome";

export const getSubmissionOutcome = (result: SubmissionResult): Outcome => {
  const code = result.status === "submitted" ? null : result.error.code;

  return {
    status: result.status,
    code,
    authorization: null,
    tokens: null,
    badge: null,
  };
};
