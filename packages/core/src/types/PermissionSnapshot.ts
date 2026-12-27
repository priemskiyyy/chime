import type { PermissionState } from "src/types/PermissionState";
import type { ChimeError } from "src/utils/ChimeError";

/**
 * The last known OS notification settings, discriminated on `status`. A
 * refresh that fails keeps the previous settings and records the error; it
 * never turns into a denial. `checked.at` is the instant the settings were
 * last published, in epoch milliseconds from the Chime's clock. The read that
 * `display` and `schedule` make before submitting does not stamp it when it
 * finds the settings unchanged.
 *
 * @example
 * ```ts
 * const permission = chime.permissions.get();
 *
 * if (permission.status === "error") {
 *   console.log(permission.error.code);
 * }
 * ```
 */
export type PermissionSnapshot = PermissionState & {
  /**
   * True while a read or a request is in flight.
   */
  refreshing: boolean;
} & (
    | {
        /**
         * Before the first read: nothing was read and nothing failed.
         */
        status: "uninitialized";
        checked: null;
        error: null;
      }
    | {
        /**
         * After a read or a prompt answered, at `checked.at`.
         */
        status: "ready";
        checked: { at: number };
        error: null;
      }
    | {
        /**
         * The adapter cannot read permission, or a call was refused with
         * `UNSUPPORTED_OPERATION`, which `error` then carries. A read made
         * before keeps its `checked`.
         */
        status: "unsupported";
        checked: { at: number } | null;
        error: ChimeError | null;
      }
    | {
        /**
         * The last read or request failed. The settings and `checked` stay as
         * the last good read left them, and `error` says why.
         */
        status: "error";
        checked: { at: number } | null;
        error: ChimeError;
      }
  );
