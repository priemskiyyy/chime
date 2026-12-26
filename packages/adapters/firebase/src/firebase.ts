import type { RemoteMessage } from "@react-native-firebase/messaging";
import {
  ChimeError,
  createNotificationAdapter,
  readPlatform,
} from "@priemskiyyy/chime";
import type {
  NativePorts,
  Operation,
  PermissionOptions,
} from "@priemskiyyy/chime";
import type { FirebaseEndpoint } from "src/types/FirebaseEndpoint";
import type { FirebaseLike } from "src/types/FirebaseLike";
import type { FirebaseAdapterOptions } from "src/types/FirebaseAdapterOptions";
import { getObservation } from "src/utils/getObservation";
import { getPermission } from "src/utils/getPermission";
import { getRegistration } from "src/utils/getRegistration";

/**
 * Firebase Cloud Messaging as a Chime push transport, over the modular
 * `@react-native-firebase/messaging` exports and the `Messaging` instance the
 * application initialized. It registers for push, reads permission (and
 * requests it on iOS only), receives messages and runs the background
 * handler. Pass React Native's `Platform.OS` as it is: any value other than
 * `ios` or `android` throws `INVALID_CONFIGURATION`. Pair it with a presenter
 * through `combine` when the application also displays local notifications,
 * and register background work at the application's entry point.
 *
 * @example
 * ```ts
 * import * as Messaging from "@react-native-firebase/messaging";
 * import { Platform } from "react-native";
 *
 * const chime = new Chime({
 *   adapter: firebase({
 *     sdk: Messaging,
 *     messaging: Messaging.getMessaging(),
 *     platform: Platform.OS,
 *   }),
 *   schema,
 * });
 * ```
 */
export const firebase = <
  TMessaging extends object,
  TSdk extends FirebaseLike<TMessaging>,
>(
  options: FirebaseAdapterOptions<TMessaging, TSdk>,
) => {
  const { sdk, messaging, platform } = options;
  const os = readPlatform(platform, "firebase");

  const operations: Operation[] = [
    "permission.read",
    "push.register",
    "push.refresh",
    "background",
  ];

  if (os === "ios") {
    operations.push("permission.request");
  }

  return createNotificationAdapter<
    { sdk: TSdk; messaging: typeof messaging },
    FirebaseEndpoint,
    RemoteMessage
  >({
    native: { sdk, messaging },
    descriptor: {
      id: "firebase",
      operations,
      resources: [{ key: messaging, name: "chime.notifications" }],
      actions: { foreground: false, background: false, text: false },
    },
    acquire: (context) => {
      context.cleanup(
        sdk.onMessage(messaging, (message) => {
          context.sink.foreground(getObservation(message, "live"));
        }),
      );

      if (!context.active()) {
        return { ports: {}, ready: Promise.resolve(undefined) };
      }

      context.cleanup(
        sdk.onTokenRefresh(messaging, (token) => {
          context.sink.registration(getRegistration(token));
        }),
      );

      if (!context.active()) {
        return { ports: {}, ready: Promise.resolve(undefined) };
      }

      const ports: NativePorts<FirebaseEndpoint, RemoteMessage> = {
        initial: async () => {
          const message = await sdk.getInitialNotification(messaging);

          if (message === null) {
            return null;
          }

          return {
            ...getObservation(message, "initial"),
            kind: "press",
            action: null,
            input: undefined,
          };
        },
        permissions: {
          read: async () =>
            getPermission(await sdk.hasPermission(messaging), os),
          ...(os === "ios"
            ? {
                request: async (request: PermissionOptions) =>
                  getPermission(
                    await sdk.requestPermission(messaging, request),
                    os,
                  ),
              }
            : {}),
        },
        push: {
          register: async () => {
            if (!sdk.isDeviceRegisteredForRemoteMessages(messaging)) {
              await sdk.registerDeviceForRemoteMessages(messaging);
            }

            if (!context.active()) {
              throw new ChimeError({
                code: "DISPOSED",
                operation: "firebase.push.register",
              });
            }

            return getRegistration(await sdk.getToken(messaging));
          },
          refresh: async () => getRegistration(await sdk.getToken(messaging)),
        },
      };

      context.cleanup(
        sdk.onNotificationOpenedApp(messaging, (message) => {
          context.sink.interaction({
            ...getObservation(message, "live"),
            kind: "press",
            action: null,
            input: undefined,
          });
        }),
      );

      return {
        ports,
        ready: Promise.resolve(undefined),
        background: async () => {
          sdk.setBackgroundMessageHandler(messaging, async (message) =>
            context.sink.background(getObservation(message, "live")),
          );
        },
      };
    },
  });
};
