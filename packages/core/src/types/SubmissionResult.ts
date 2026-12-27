import type { NotificationRef } from "src/types/NotificationRef";
import type { ChimeError } from "src/utils/ChimeError";

/**
 * The result of a native submission. `submitted` confirms that the SDK
 * accepted the call, never that anything is visible; `failed` means the SDK
 * was not asked or refused; `unknown` means the call may have taken effect,
 * so reconcile with the lists before retrying.
 *
 * @example
 * ```ts
 * if (result.status === "submitted") {
 *   console.log(result.ref.id);
 * }
 * ```
 */
export type SubmissionResult =
  | { status: "submitted"; operation: { id: string }; ref: NotificationRef }
  | { status: "failed"; operation: { id: string }; error: ChimeError }
  | {
      status: "unknown";
      operation: { id: string };
      ref: NotificationRef | null;
      error: ChimeError;
    };
