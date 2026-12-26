import type { ChimeError } from "src/utils/ChimeError";

/**
 * The app icon badge count as last read or written, with how old it is,
 * discriminated on `status`. A read that fails, or a write whose outcome is
 * unknown, sets `status` to `error` and keeps the last count; the count is
 * never cleared by a failure. `value` is a count of items, 0 or more, and
 * `checked.at` is the instant it was last read or written, in epoch
 * milliseconds from the Chime's clock.
 *
 * @example
 * ```ts
 * const badge = chime.badge.get();
 *
 * if (badge.status === "ready") {
 *   console.log(badge.value, badge.checked.at);
 * }
 * ```
 */
export type BadgeSnapshot = {
  /**
   * True while a read is in flight.
   */
  refreshing: boolean;
} & (
  | {
      /**
       * `uninitialized` before the first read or write, and `unsupported`
       * when the adapter has no badge.
       */
      status: "uninitialized" | "unsupported";
      value: null;
      checked: null;
      error: null;
    }
  | {
      /**
       * After a read or an accepted write.
       */
      status: "ready";
      value: number;
      checked: { at: number };
      error: null;
    }
  | {
      /**
       * After a failed read, or a write of unknown outcome, which `error`
       * then reports as `OUTCOME_UNKNOWN` until a read or the SDK settles
       * it. `value` is the last count, or `null` when none was known.
       */
      status: "error";
      value: number | null;
      checked: { at: number } | null;
      error: ChimeError;
    }
);
