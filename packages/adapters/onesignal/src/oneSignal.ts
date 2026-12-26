import type {
  NotificationClickEvent,
  NotificationWillDisplayEvent,
  OSNotification,
  PushSubscriptionChangedState,
} from "react-native-onesignal";
import {
  ChimeError,
  createNotificationAdapter,
  readPlatform,
} from "@priemskiyyy/chime";
import type { PermissionState } from "@priemskiyyy/chime";
import type { OneSignalAdapterOptions } from "src/types/OneSignalAdapterOptions";
import type { OneSignalEndpoint } from "src/types/OneSignalEndpoint";
import type { OneSignalLike } from "src/types/OneSignalLike";
import { AUTHORIZATION } from "src/utils/constants/authorization";
import { getObservation } from "src/utils/getObservation";
import { getPermission } from "src/utils/getPermission";
import { getRegistration } from "src/utils/getRegistration";

/**
 * OneSignal as Chime's managed-push adapter, over the `OneSignal` export the
 * application initialized: permission, subscription and native-token discovery
 * with rotation, original foreground control and click actions. Chime never
 * initializes, logs in, opts in or out, and it never displays a notification
 * of its own through OneSignal.
 *
 * Pass React Native's `Platform.OS` as is. Any value other than `ios` or
 * `android` throws `INVALID_CONFIGURATION` at construction.
 *
 * @example
 * ```ts
 * import { Platform } from "react-native";
 * import { OneSignal } from "react-native-onesignal";
 *
 * OneSignal.initialize(ONESIGNAL_APP_ID);
 *
 * const chime = new Chime({
 *   adapter: oneSignal({ sdk: OneSignal, platform: Platform.OS }),
 *   schema: { message: z.string() },
 * });
 * ```
 */
export const oneSignal = <TSdk extends OneSignalLike>({
  sdk,
  platform,
}: OneSignalAdapterOptions<TSdk>) => {
  const os = readPlatform(platform, "oneSignal");

  return createNotificationAdapter<TSdk, OneSignalEndpoint, OSNotification>({
    native: sdk,
    descriptor: {
      id: "onesignal",
      operations: [
        "permission.read",
        "permission.request",
        "push.register",
        "push.refresh",
      ],
      resources: [
        { key: sdk.Notifications, name: "chime.notifications" },
        { key: sdk.User.pushSubscription, name: "chime.subscription" },
      ],
      actions: { foreground: true, background: false, text: false },
    },
    acquire: (context) => {
      const foreground = (event: NotificationWillDisplayEvent) => {
        const notification = event.getNotification();

        const resolution = context.sink.foreground(
          getObservation(notification, true),
        );

        // A policy can dispose the runtime; OneSignal's own default then applies.
        if (resolution === "delegate-original" || !context.active()) {
          return;
        }

        // OneSignal honors preventDefault only while this listener is running.
        event.preventDefault();

        if (resolution === "suppress-original") {
          return;
        }

        try {
          notification.display();
        } catch {
          context.sink.error(
            new ChimeError({
              code: "NATIVE_REJECTION",
              operation: "onesignal.foreground.display",
              outcome: "unknown",
            }),
          );
        }
      };

      const click = (event: NotificationClickEvent) => {
        const observation = getObservation(event.notification, false);

        const action = event.result.actionId;

        // The Android bridge sends a null actionId for a tap on the body.
        if (typeof action !== "string" || action.length === 0) {
          context.sink.interaction({
            ...observation,
            kind: "press",
            action: null,
            input: undefined,
          });

          return;
        }

        context.sink.interaction({
          ...observation,
          kind: "action",
          action,
          input: undefined,
        });
      };

      const change = (event: PushSubscriptionChangedState) => {
        context.sink.registration(getRegistration(event.current));
      };

      sdk.Notifications.addEventListener("foregroundWillDisplay", foreground);
      context.cleanup(() =>
        sdk.Notifications.removeEventListener(
          "foregroundWillDisplay",
          foreground,
        ),
      );

      if (!context.active()) {
        return { ports: {}, ready: Promise.resolve() };
      }

      sdk.Notifications.addEventListener("click", click);
      context.cleanup(() =>
        sdk.Notifications.removeEventListener("click", click),
      );

      if (!context.active()) {
        return { ports: {}, ready: Promise.resolve() };
      }

      sdk.User.pushSubscription.addEventListener("change", change);
      context.cleanup(() =>
        sdk.User.pushSubscription.removeEventListener("change", change),
      );

      // Both reads start together so a disposal cannot land between them.
      const readPermission = async (): Promise<PermissionState> => {
        if (os === "ios") {
          const [canAsk, code] = await Promise.all([
            sdk.Notifications.canRequestPermission(),
            sdk.Notifications.permissionNative(),
          ]);

          return getPermission(AUTHORIZATION.get(code) ?? "unknown", canAsk);
        }

        const [canAsk, granted] = await Promise.all([
          sdk.Notifications.canRequestPermission(),
          sdk.Notifications.getPermissionAsync(),
        ]);

        if (granted) {
          return getPermission("authorized", canAsk);
        }

        return getPermission(canAsk ? "not-determined" : "denied", canAsk);
      };

      const readRegistration = async () => {
        const [id, token, optedIn] = await Promise.all([
          sdk.User.pushSubscription.getIdAsync(),
          sdk.User.pushSubscription.getTokenAsync(),
          sdk.User.pushSubscription.getOptedInAsync(),
        ]);

        return getRegistration({ id, token, optedIn });
      };

      return {
        ready: Promise.resolve(),
        ports: {
          permissions: {
            read: readPermission,
            request: async (request) => {
              if (
                request.provisional ||
                !request.alert ||
                !request.sound ||
                !request.badge
              ) {
                throw new ChimeError({
                  code: "UNSUPPORTED_OPERATION",
                  operation: "onesignal.permission.options",
                });
              }

              await sdk.Notifications.requestPermission(false);

              if (!context.active()) {
                throw new ChimeError({
                  code: "DISPOSED",
                  operation: "onesignal.permission.request",
                });
              }

              return readPermission();
            },
          },
          push: { register: readRegistration, refresh: readRegistration },
        },
      };
    },
  });
};
