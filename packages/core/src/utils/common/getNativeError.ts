import { ChimeError } from "src/utils/ChimeError";

export const getNativeError = (
  error: unknown,
  operation: string,
  outcome: "not-started" | "unknown",
) => {
  if (error instanceof ChimeError) {
    return error;
  }

  return new ChimeError({ code: "NATIVE_REJECTION", operation, outcome });
};
