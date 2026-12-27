import type { Failure } from "src/types/Failure";
import type { ChimeError } from "src/utils/ChimeError";

/**
 * The result of a badge read or write. `unknown` means this write may have
 * taken effect. Later writes fail with `OUTCOME_UNKNOWN`, without reaching the
 * SDK, until the SDK settles that call or a `refresh()` does.
 *
 * @example
 * ```ts
 * const result = await chime.badge.set(3);
 *
 * if (result.status === "ready") {
 *   console.log(result.value);
 * }
 * ```
 */
export type BadgeResult =
  | { status: "ready"; value: number }
  | { status: "unknown"; error: ChimeError }
  | Failure;
