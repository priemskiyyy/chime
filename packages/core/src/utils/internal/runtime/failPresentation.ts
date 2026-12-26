import type { SubmissionResult } from "src/types/SubmissionResult";
import { ChimeError } from "src/utils/ChimeError";

export const failPresentation = (
  code: "UNSUPPORTED_OPERATION" | "INVALID_PAYLOAD",
): Promise<SubmissionResult> =>
  Promise.resolve({
    status: "failed",
    operation: { id: "background-presentation" },
    error: new ChimeError({ code, operation: "background.present" }),
  });
