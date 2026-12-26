import type { ChimeError } from "src/utils/ChimeError";

/**
 * Validated output or a redacted boundary failure.
 *
 * @example
 * ```ts
 * const result: ValidationResult<string> = { status: "valid", value: "hello" };
 * ```
 */
export type ValidationResult<TValue> =
  { status: "valid"; value: TValue } | { status: "invalid"; error: ChimeError };
