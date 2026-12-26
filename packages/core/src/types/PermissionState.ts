/**
 * The OS authorization and the settings behind it. It says nothing about the
 * provider's consent or about whether a backend knows the device.
 *
 * @example
 * ```ts
 * const { authorization } = chime.permissions.get();
 * ```
 */
export type PermissionState = {
  /**
   * `not-determined` before the user chose, `denied`, `authorized`, iOS
   * `provisional` (quiet) or `ephemeral` (App Clips), and `unknown` when
   * nothing was read yet or the SDK did not say: the snapshot's `status`
   * tells which. A failed read never becomes `denied`.
   */
  authorization:
    | "not-determined"
    | "denied"
    | "authorized"
    | "provisional"
    | "ephemeral"
    | "unknown";
  /**
   * Whether `permissions.request()` can still show the system prompt: `yes`,
   * `no` once the OS will not ask again (then only Settings can change the
   * answer), and `unknown` when the SDK does not say. All three are strings,
   * so `if (canAsk)` is always true: compare it, such as `canAsk !== "no"`.
   */
  canAsk: "yes" | "no" | "unknown";
  /**
   * Per-capability settings the user can change in Settings.
   */
  settings: {
    alert: "enabled" | "disabled" | "unknown" | "unsupported";
    sound: "enabled" | "disabled" | "unknown" | "unsupported";
    badge: "enabled" | "disabled" | "unknown" | "unsupported";
  };
};
