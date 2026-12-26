import { ChimeError } from "src/utils/ChimeError";
import { getNativeError } from "src/utils/common/getNativeError";
import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import type { Failure } from "src/types/Failure";
import type { OperationOptions } from "src/types/OperationOptions";

export const waitFor = <TValue>(
  run: () => TValue | Promise<TValue>,
  options: OperationOptions,
  operation: string,
  outcome: "not-started" | "unknown",
  lifetime?: AbortSignal,
): Promise<{ status: "completed"; value: TValue } | Failure> =>
  new Promise((resolve) => {
    let settled = false;

    const finish = (
      result: { status: "completed"; value: TValue } | Failure,
    ) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", handleAbort);
      lifetime?.removeEventListener("abort", handleDispose);
      resolve(result);
    };

    const handleAbort = () =>
      finish({
        status: "failed",
        error: new ChimeError({ code: "CANCELLED", operation, outcome }),
      });

    const handleDispose = () =>
      finish({
        status: "failed",
        error: new ChimeError({ code: "DISPOSED", operation, outcome }),
      });

    const timer = setTimeout(
      () =>
        finish({
          status: "failed",
          error: new ChimeError({ code: "TIMEOUT", operation, outcome }),
        }),
      options.timeout ?? DEFAULT_OPERATION_TIMEOUT,
    );

    new Promise<TValue>((accept) => accept(run())).then(
      (value) => finish({ status: "completed", value }),
      (error: unknown) =>
        finish({
          status: "failed",
          error: getNativeError(error, operation, outcome),
        }),
    );

    if (options.signal?.aborted) {
      handleAbort();

      return;
    }

    if (lifetime?.aborted) {
      handleDispose();

      return;
    }

    options.signal?.addEventListener("abort", handleAbort);
    lifetime?.addEventListener("abort", handleDispose);
  });
