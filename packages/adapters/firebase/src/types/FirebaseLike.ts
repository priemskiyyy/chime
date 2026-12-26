import type * as FirebaseMessaging from "@react-native-firebase/messaging";
import type { Messaging } from "@react-native-firebase/messaging";

type Native = Pick<
  typeof FirebaseMessaging,
  | "onMessage"
  | "onNotificationOpenedApp"
  | "onTokenRefresh"
  | "getInitialNotification"
  | "setBackgroundMessageHandler"
  | "getToken"
  | "hasPermission"
  | "requestPermission"
  | "registerDeviceForRemoteMessages"
  | "isDeviceRegisteredForRemoteMessages"
>;

/**
 * The modular functions of `@react-native-firebase/messaging` the adapter
 * calls, over one injected `Messaging` instance type. The module namespace
 * satisfies it, so the package imports no SDK. Functions that change the
 * application's Firebase setup, such as `deleteToken` or `subscribeToTopic`,
 * are deliberately absent: the adapter cannot call them.
 *
 * @example
 * ```ts
 * import * as Messaging from "@react-native-firebase/messaging";
 *
 * const sdk: FirebaseLike<Messaging.Messaging> = Messaging;
 * ```
 */
export type FirebaseLike<TMessaging extends object = Messaging> = {
  [TName in keyof Native]: (
    ...parameters: Parameters<Native[TName]> extends [Messaging, ...infer TRest]
      ? [TMessaging, ...TRest]
      : never
  ) => ReturnType<Native[TName]>;
};
