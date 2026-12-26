import type { ChimeErrorCode } from "src/types/ChimeErrorCode";

/**
 * What a `ChimeError` is built from. Only `INVALID_CONFIGURATION` takes a
 * `message` of its own, built from names the application chose; every other
 * code carries its table message, so a provider's text cannot reach one.
 *
 * @example
 * ```ts
 * const options: ChimeErrorOptions = { code: "DISPOSED", operation: "display" };
 * ```
 */
export type ChimeErrorOptions = {
  /**
   * Where the error arose, such as `display` or `interactions.consume`. It
   * is appended to the message in parentheses.
   */
  operation: string;
  /**
   * Whether the native SDK may have acted. `not-started` means it was never
   * called, `rejected` that it refused, `unknown` that it may have taken
   * effect. Defaults to `not-started`.
   */
  outcome?: "not-started" | "rejected" | "unknown";
} & (
  | { code: "INVALID_CONFIGURATION"; message?: string }
  | { code: Exclude<ChimeErrorCode, "INVALID_CONFIGURATION">; message?: never }
);
