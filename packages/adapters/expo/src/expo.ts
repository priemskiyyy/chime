import {
  ChimeError,
  createNotificationAdapter,
  decodeNotificationRef,
  readPlatform,
} from "@priemskiyyy/chime";
import type {
  NativeNotificationRequest,
  NativeResult,
  NotificationRef,
  Operation,
} from "@priemskiyyy/chime";
import type { Notification } from "expo-notifications";
import type { ExpoAdapterOptions } from "src/types/ExpoAdapterOptions";
import type { ExpoEndpoint } from "src/types/ExpoEndpoint";
import type { ExpoEvent } from "src/types/ExpoEvent";
import type { ExpoLike } from "src/types/ExpoLike";
import {
  PRESENT,
  PRESENT_ON_ANDROID,
  SUPPRESS,
} from "src/utils/constants/native";
import { ExpoRegistration } from "src/utils/ExpoRegistration";
import { getContent } from "src/utils/getContent";
import { getInteraction } from "src/utils/getInteraction";
import { getObservation } from "src/utils/getObservation";
import { getPermission } from "src/utils/getPermission";
import { getTrigger } from "src/utils/getTrigger";
import { registerBackground } from "src/utils/registerBackground";
import { Repeats } from "src/utils/Repeats";
import { setBadge } from "src/utils/setBadge";
import { setUp } from "src/utils/setUp";

/**
 * Expo Notifications as one Chime adapter, over the `expo-notifications`
 * module the application already set up. Pass `Platform.OS` and one call builds
 * it on iOS and Android; any other platform throws `INVALID_CONFIGURATION`.
 * Creating it calls nothing: listeners, the foreground handler, the Android
 * channel and the iOS categories are only installed when the Chime starts, and
 * removed again on `dispose()`. A channel created with the default importance
 * shows no heads-up banner on Android; pass `importance: "high"` for messages.
 *
 * @example
 * ```ts
 * import * as Notifications from "expo-notifications";
 * import { Platform } from "react-native";
 * import { Chime } from "@priemskiyyy/chime";
 * import { expo } from "@priemskiyyy/chime-expo";
 * import { z } from "zod";
 *
 * const chime = new Chime({
 *   adapter: expo({
 *     sdk: Notifications,
 *     platform: Platform.OS,
 *     push: { service: "native" },
 *     android: {
 *       channel: { id: "relay", name: "Relay", importance: "high" },
 *     },
 *   }),
 *   schema: { message: z.string() },
 * });
 *
 * await chime.start();
 * ```
 */
export const expo = <TSdk extends ExpoLike>(
  options: ExpoAdapterOptions<TSdk>,
) => {
  const os = readPlatform(options.platform, "expo");
  const { sdk, background } = options;
  const channel = os === "android" ? options.android?.channel : undefined;
  const present = os === "android" ? PRESENT_ON_ANDROID : PRESENT;
  // On Android Expo clears a badge by removing every notification of the app, and knows only a count that this process wrote.
  const hasBadge = os === "ios";

  const operations: Operation[] = [
    "permission.read",
    "permission.request",
    "push.register",
    "push.refresh",
    "display",
    "schedule",
    "displayed.list",
    "displayed.dismiss",
    "scheduled.list",
    "scheduled.cancel",
  ];

  const resources: { key: object; name: string }[] = [
    { key: sdk, name: "chime.notifications" },
  ];

  if (hasBadge) {
    operations.push("badge.read", "badge.set");
  }

  if (background !== undefined) {
    operations.push("background");
    resources.push({ key: background.manager, name: background.task.id });
  }

  return createNotificationAdapter<TSdk, ExpoEndpoint, ExpoEvent>({
    native: sdk,
    descriptor: {
      id: "expo",
      operations,
      resources,
      actions: {
        foreground: true,
        background: os === "android" && background !== undefined,
        text: true,
      },
    },
    acquire: (context) => {
      const registration = new ExpoRegistration(options, context);
      const repeats = new Repeats();

      const observe = (notification: Notification) => {
        const observation = getObservation(notification, context, "live");

        repeats.seen(observation, context.now());

        return observation;
      };

      const responseSubscription = sdk.addNotificationResponseReceivedListener(
        (response) => {
          const interaction = getInteraction(
            response,
            sdk.DEFAULT_ACTION_IDENTIFIER,
            context,
            "live",
          );

          if (repeats.seen(interaction, context.now())) {
            return;
          }

          context.sink.interaction(interaction);
        },
      );

      context.cleanup(() => {
        responseSubscription.remove();
      });

      if (!context.active()) {
        return { ports: {}, ready: Promise.resolve(undefined) };
      }

      const receivedSubscription = sdk.addNotificationReceivedListener(
        (notification) => {
          context.sink.foreground(observe(notification));
        },
      );

      context.cleanup(() => {
        receivedSubscription.remove();
      });

      if (!context.active()) {
        return { ports: {}, ready: Promise.resolve(undefined) };
      }

      const tokenSubscription = sdk.addPushTokenListener(registration.rotate);

      context.cleanup(() => {
        tokenSubscription.remove();
      });

      if (!context.active()) {
        return { ports: {}, ready: Promise.resolve(undefined) };
      }

      sdk.setNotificationHandler({
        handleNotification: async (notification) => {
          const resolution = context.sink.foreground(observe(notification));

          if (resolution === "permit-original") {
            return present;
          }

          if (resolution === "delegate-original") {
            return options.foreground?.delegate ?? SUPPRESS;
          }

          return SUPPRESS;
        },
      });
      context.cleanup(() => {
        sdk.setNotificationHandler(null);
      });

      const submit = async (
        request: NativeNotificationRequest,
        trigger?: { at: number },
      ): Promise<NativeResult<NotificationRef>> => {
        const content = getContent(request, context.definitions);

        if (content instanceof ChimeError) {
          return { status: "rejected", error: content };
        }

        const channelId =
          os === "android"
            ? (request.android.channel?.id ?? channel?.id)
            : undefined;

        const id = await sdk.scheduleNotificationAsync({
          identifier: String(request.ref.native.id),
          content,
          trigger: getTrigger(trigger, channelId),
        });

        return {
          status: "accepted",
          value: { ...request.ref, native: { id } },
        };
      };

      const refs = (ids: string[]) =>
        ids.flatMap((id) => {
          const ref = decodeNotificationRef(id, {
            namespace: context.namespace,
            owner: context.owner,
          });

          if (ref === null) {
            return [];
          }

          return [ref];
        });

      return {
        ready: setUp({ sdk, channel, context }),
        ...(background === undefined
          ? {}
          : {
              background: () =>
                registerBackground({ background, sdk, context, repeats }),
            }),
        ports: {
          initial: async () => {
            const response = await sdk.getLastNotificationResponseAsync();

            if (response === null) {
              return null;
            }

            return getInteraction(
              response,
              sdk.DEFAULT_ACTION_IDENTIFIER,
              context,
              "initial",
            );
          },
          permissions: {
            read: async () => getPermission(await sdk.getPermissionsAsync()),
            request: async (request) =>
              getPermission(
                await sdk.requestPermissionsAsync({
                  ios: {
                    allowAlert: request.alert,
                    allowBadge: request.badge,
                    allowSound: request.sound,
                    allowProvisional: request.provisional,
                  },
                }),
              ),
          },
          push: { register: registration.read, refresh: registration.read },
          display: (request) => submit(request),
          schedule: (request, trigger) => submit(request, trigger),
          displayed: {
            list: async () => ({
              refs: refs(
                (await sdk.getPresentedNotificationsAsync()).map(
                  (notification) => notification.request.identifier,
                ),
              ),
              completeness: "complete",
            }),
            dismiss: async (ref) => {
              await sdk.dismissNotificationAsync(String(ref.native.id));

              return { status: "accepted", value: undefined };
            },
          },
          scheduled: {
            list: async () => ({
              refs: refs(
                (await sdk.getAllScheduledNotificationsAsync()).map(
                  (request) => request.identifier,
                ),
              ),
              completeness: "complete",
            }),
            cancel: async (ref) => {
              await sdk.cancelScheduledNotificationAsync(String(ref.native.id));

              return { status: "accepted", value: undefined };
            },
          },
          ...(hasBadge
            ? {
                badge: {
                  read: () => sdk.getBadgeCountAsync(),
                  set: (count: number) => setBadge({ sdk, count }),
                },
              }
            : {}),
        },
      };
    },
  });
};
