/**
 * A reference the runtime owns to one native notification. It identifies the
 * notification for `dismiss` and `cancel`; it is not a delivery receipt.
 *
 * @example
 * ```ts
 * await chime.displayed.dismiss(ref);
 * ```
 */
export type NotificationRef = {
  /**
   * The namespace of the Chime that minted it.
   */
  namespace: string;
  /**
   * The adapter id that owns it.
   */
  owner: string;
  /**
   * The `id` the application chose.
   */
  id: string;
  /**
   * The identifier the SDK knows it by.
   */
  native: { id: string | number };
};
