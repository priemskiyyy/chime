import type { ChimeErrorOptions } from "src/types/ChimeErrorOptions";
import { ERROR_MESSAGES } from "src/utils/constants/errorMessages";

/**
 * An error Chime created, with a `code` to branch on and an `outcome` that
 * says whether native work may have happened. The message reads `<what went
 * wrong> (<operation>)`. What a provider SDK threw is never wrapped,
 * forwarded or kept as a `cause`.
 *
 * Misuse throws, and everything else is returned. These throw: invalid
 * options (the constructor, `combine`), a second `interactions.consume`
 * while one is registered or after `dispose`, and a different handler passed
 * to `registerBackgroundHandler`. One rejects the returned promise instead: a
 * per-call `timeout` that is not a number of milliseconds. Every other
 * failure resolves as `{ status: "failed", error }`, or as `unknown` when a
 * native call may have taken effect, so a runtime state such as a disposed
 * Chime never needs a `try`. A `display`, `schedule` or presentation that
 * fails with `PERMISSION_REQUIRED` found the permission denied and never
 * called the SDK.
 *
 * @example
 * ```ts
 * const result = await chime.display(request);
 *
 * if (result.status === "failed" && result.error.code === "DISPOSED") {
 *   return;
 * }
 * ```
 */
export class ChimeError extends Error {
  override name = "ChimeError";
  code;
  operation;
  outcome;

  constructor(options: ChimeErrorOptions) {
    const { code, operation, outcome = "not-started", message } = options;

    super(
      `${code === "INVALID_CONFIGURATION" && message !== undefined ? message : ERROR_MESSAGES[code]} (${operation})`,
    );

    this.code = code;
    this.operation = operation;
    this.outcome = outcome;
  }
}
