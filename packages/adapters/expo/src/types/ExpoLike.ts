import type * as ExpoNotifications from "expo-notifications";

/**
 * The part of `expo-notifications` the adapter calls. The module itself
 * satisfies it, so this package imports no SDK. Cancel-all, dismiss-all,
 * channel deletion and task unregistration are deliberately absent: the
 * adapter cannot call them.
 *
 * @example
 * ```ts
 * import * as Notifications from "expo-notifications";
 *
 * const sdk: ExpoLike = Notifications;
 * ```
 */
export type ExpoLike = Pick<
  typeof ExpoNotifications,
  | "addNotificationReceivedListener"
  | "addNotificationResponseReceivedListener"
  | "addPushTokenListener"
  | "setNotificationHandler"
  | "getLastNotificationResponseAsync"
  | "getPermissionsAsync"
  | "requestPermissionsAsync"
  | "getDevicePushTokenAsync"
  | "getExpoPushTokenAsync"
  | "scheduleNotificationAsync"
  | "getPresentedNotificationsAsync"
  | "dismissNotificationAsync"
  | "getAllScheduledNotificationsAsync"
  | "cancelScheduledNotificationAsync"
  | "getBadgeCountAsync"
  | "setBadgeCountAsync"
  | "setNotificationChannelAsync"
  | "setNotificationCategoryAsync"
  | "registerTaskAsync"
  | "DEFAULT_ACTION_IDENTIFIER"
>;
