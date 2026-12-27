import type { NativeAction } from "src/types/NativeAction";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationRef } from "src/types/NotificationRef";

/**
 * The validated, copied request the runtime hands one adapter to present, and
 * the shape `mock.submissions` records. Applications build a
 * `LocalNotificationRequest`; the runtime derives this from it.
 *
 * @example
 * ```ts
 * const [request] = mock.submissions;
 *
 * expect(request?.ref.id).toBe("break");
 * ```
 */
export type NativeNotificationRequest = {
  /**
   * The schema entry name the envelope carries.
   */
  type: string;
  /**
   * The reference the runtime minted from the request's `id`.
   */
  ref: NotificationRef;
  /**
   * The wire envelope as a JSON string, ready to send as the data payload.
   */
  envelope: string;
  /**
   * The text to show.
   */
  content: NotificationContent;
  /**
   * The buttons to attach: every action the type declares, with its metadata
   * copied from the schema.
   */
  actions: NativeAction[];
  /**
   * Android placement.
   */
  android: { channel?: { id: string }; group?: { id: string } };
  /**
   * iOS placement.
   */
  ios: { thread?: { id: string } };
};
