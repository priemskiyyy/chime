import type { NotificationContent } from "src/types/NotificationContent";
import type { SubmissionResult } from "src/types/SubmissionResult";

/**
 * What a background handler receives with each event. The work is bounded:
 * stop when the signal aborts.
 *
 * @example
 * ```ts
 * await chime.registerBackgroundHandler(async (event, { signal }) => {
 *   if (!signal.aborted) {
 *     await refreshApplicationData();
 *   }
 * });
 * ```
 */
export type BackgroundContext = {
  /**
   * Aborts when the handler's time is up or the Chime is disposed.
   */
  signal: AbortSignal;
  /**
   * When the notification stops being valid, or `null` for no expiry: the
   * earliest of the native expiry and the envelope's `expires`, which for an
   * action is the action's. The handler's time ends there at the latest, and
   * a push or action already past its envelope's `expires` never reaches the
   * handler: an `error` event reports `EXPIRED`.
   */
  expires: {
    /**
     * The instant, in epoch milliseconds.
     */
    at: number;
  } | null;
  /**
   * A key that repeats for a repeated delivery of the same native event, or
   * `null`.
   */
  idempotency: { key: string } | null;
  /**
   * Presents the event's own notification through this Chime's adapter, once.
   * A data-only message carries no text, so pass the `content` to show: each
   * field of it replaces the message's own. It fails with `INVALID_PAYLOAD`
   * if the result has neither a title nor a body, with `PERMISSION_REQUIRED`
   * if the permission is read as denied, and with
   * `UNSUPPORTED_OPERATION` if the adapter cannot present, the provider
   * shows the message itself, the event is an action or the handler's time
   * is up. Only one presentation happens per callback:
   * a repeated call returns the first call's promise and its `content` is
   * ignored.
   */
  present: (content?: NotificationContent) => Promise<SubmissionResult>;
};
