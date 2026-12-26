import { ChimeError } from "src/utils/ChimeError";
import type { NativeResult } from "src/types/NativeResult";

export const getUnsupported = (operation: string): NativeResult<never> => ({
  status: "rejected",
  error: new ChimeError({ code: "UNSUPPORTED_OPERATION", operation }),
});
