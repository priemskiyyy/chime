import type notifee from "@notifee/react-native";

/**
 * The part of the default `@notifee/react-native` export that the adapter
 * calls. The application passes its own import, which satisfies this type
 * structurally, so the package never loads the SDK itself.
 *
 * @example
 * ```ts
 * import notifeeSdk from "@notifee/react-native";
 *
 * const sdk: NotifeeLike = notifeeSdk;
 * ```
 */
export type NotifeeLike = Pick<
  typeof notifee,
  | "onForegroundEvent"
  | "onBackgroundEvent"
  | "getInitialNotification"
  | "getNotificationSettings"
  | "requestPermission"
  | "openNotificationSettings"
  | "displayNotification"
  | "createTriggerNotification"
  | "getDisplayedNotifications"
  | "getTriggerNotifications"
  | "cancelDisplayedNotification"
  | "cancelTriggerNotification"
  | "getBadgeCount"
  | "setBadgeCount"
  | "createChannel"
  | "setNotificationCategories"
>;
