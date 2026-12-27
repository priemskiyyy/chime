import type { NativeResult } from "src/types/NativeResult";
import { ChimeError } from "src/utils/ChimeError";

export const getUnsupported = (operation: string): NativeResult<never> => ({
  status: "rejected",
  error: new ChimeError({ code: "UNSUPPORTED_OPERATION", operation }),
});
