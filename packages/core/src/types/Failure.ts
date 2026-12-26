import type { ChimeError } from "src/utils/ChimeError";

/**
 * The expected way an operation fails: it is returned, not thrown. Misuse is
 * the exception and throws; see `ChimeError`.
 *
 * @example
 * ```ts
 * const failure: Failure = { status: "failed", error };
 * ```
 */
export type Failure = { status: "failed"; error: ChimeError };
