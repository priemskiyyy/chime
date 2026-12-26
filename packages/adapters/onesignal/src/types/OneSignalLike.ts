import type { OneSignal } from "react-native-onesignal";

/**
 * The part of the `OneSignal` export Chime calls, and nothing more. Login,
 * initialization and opt-in are not in it, so they stay with the application.
 *
 * @example
 * ```ts
 * import { OneSignal } from "react-native-onesignal";
 *
 * const sdk: OneSignalLike = OneSignal;
 * ```
 */
export type OneSignalLike = {
  Notifications: Pick<
    typeof OneSignal.Notifications,
    | "addEventListener"
    | "removeEventListener"
    | "getPermissionAsync"
    | "requestPermission"
    | "canRequestPermission"
    | "permissionNative"
  >;
  User: {
    pushSubscription: Pick<
      typeof OneSignal.User.pushSubscription,
      | "addEventListener"
      | "removeEventListener"
      | "getIdAsync"
      | "getTokenAsync"
      | "getOptedInAsync"
    >;
  };
};
