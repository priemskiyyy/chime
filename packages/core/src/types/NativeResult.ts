import type { ChimeError } from "src/utils/ChimeError";

/**
 * What a port answers for a native call: the SDK accepted it or rejected it,
 * with no implied visibility guarantee. A port never answers `unknown`; only
 * the runtime does, when a call outlives its timeout.
 *
 * @example
 * ```ts
 * const result: NativeResult<string> = { status: "accepted", value: "native-id" };
 * ```
 */
export type NativeResult<TValue> =
  | { status: "accepted"; value: TValue }
  | { status: "rejected"; error: ChimeError };
