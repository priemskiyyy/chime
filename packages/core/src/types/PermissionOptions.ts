/**
 * What one deliberate permission prompt asks for. A field you leave out of
 * `chime.permissions.request` takes the default: `alert`, `sound` and `badge`
 * true, `provisional` false.
 *
 * @example
 * ```ts
 * const snapshot = await chime.permissions.request({ provisional: true });
 * ```
 */
export type PermissionOptions = {
  /**
   * Ask to show banners and the notification list.
   */
  alert: boolean;
  /**
   * Ask to play a sound.
   */
  sound: boolean;
  /**
   * Ask to set the app icon badge.
   */
  badge: boolean;
  /**
   * iOS only: ask for quiet delivery without a prompt.
   */
  provisional: boolean;
};
