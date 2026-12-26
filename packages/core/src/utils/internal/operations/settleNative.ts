import type { NativeResult } from "src/types/NativeResult";
import { getNativeError } from "src/utils/common/getNativeError";

export const settleNative = <TValue>(
  start: () => NativeResult<TValue> | Promise<NativeResult<TValue>>,
  operation: string,
): Promise<NativeResult<TValue>> =>
  new Promise<NativeResult<TValue>>((resolve) => resolve(start())).catch(
    (error: unknown): NativeResult<TValue> => ({
      status: "rejected",
      error: getNativeError(error, operation, "unknown"),
    }),
  );
