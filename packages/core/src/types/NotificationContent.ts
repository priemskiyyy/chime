/**
 * The text the OS shows. It is separate from the application's data, which
 * travels in the wire envelope.
 *
 * @example
 * ```ts
 * const content: NotificationContent = { title: "New message" };
 * ```
 */
export type NotificationContent = {
  /**
   * The headline.
   */
  title?: string;
  /**
   * The text under the headline.
   */
  body?: string;
  /**
   * iOS only: a line between the title and the body.
   */
  subtitle?: string;
};
