import type { OperationOptions } from "src/types/OperationOptions";
import { ChimeError } from "src/utils/ChimeError";
import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import { MAX_TIMER_DELAY } from "src/utils/constants/limits";

export const readOperationOptions = (
  options: OperationOptions,
  operation: string,
): (OperationOptions & { timeout: number }) | ChimeError => {
  const timeout = options.timeout ?? DEFAULT_OPERATION_TIMEOUT;

  if (typeof timeout !== "number" || Number.isNaN(timeout) || timeout < 0) {
    return new ChimeError({
      code: "INVALID_CONFIGURATION",
      operation: `${operation}.timeout`,
      message: `timeout must be a number of milliseconds from 0 up, and anything above ${MAX_TIMER_DELAY} waits ${MAX_TIMER_DELAY}.`,
    });
  }

  return { ...options, timeout: Math.min(timeout, MAX_TIMER_DELAY) };
};
