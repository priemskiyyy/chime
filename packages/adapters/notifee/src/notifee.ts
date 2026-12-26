import type { Event, Notification } from "@notifee/react-native";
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

import type { NotifeeAdapterOptions } from "src/types/NotifeeAdapterOptions";
import type { NotifeeLike } from "src/types/NotifeeLike";
import { NATIVE } from "src/utils/constants/native";
import { getCategory } from "src/utils/getCategory";
import { getInteraction } from "src/utils/getInteraction";
import { getNotification } from "src/utils/getNotification";
import { getObservation } from "src/utils/getObservation";
import { getPermission } from "src/utils/getPermission";

/**
 * Notifee as a local presenter and interaction owner: display, one-shot
 * best-effort scheduling, owned lists and cancellation, actions and replies,
 * initial opens and, on iOS, the badge. Pass React Native's `Platform.OS` as
 * it is and one call builds the adapter for both platforms: `android` options
 * are used only on Android, where `android.channel` is required, and any
 * platform other than `ios` or `android` throws `INVALID_CONFIGURATION`. Alone
 * it is a complete local adapter; paired with Firebase through `combine` it
 * presents what the transport registers for. Nothing is called on the SDK
 * until the runtime starts.
 *
 * @example
 * ```ts
 * import notifeeSdk from "@notifee/react-native";
 * import { Platform } from "react-native";
 *
 * const chime = new Chime({
 *   adapter: notifee({
 *     sdk: notifeeSdk,
 *     platform: Platform.OS,
 *     android: {
 *       channel: { id: "messages", name: "Messages", importance: "high" },
 *     },
 *   }),
 *   schema,
 * });
 * ```
 */
export const notifee = <TSdk extends NotifeeLike>({
  sdk,
  platform,
  android,
}: NotifeeAdapterOptions<TSdk>) => {
  const os = readPlatform(platform, "notifee");
  const channel = os === "android" ? android?.channel : undefined;

  // The channel exists exactly on Android, so its presence also tells the adapter which platform setup to run.
  if (os === "android" && channel === undefined) {
    throw new ChimeError({
      code: "INVALID_CONFIGURATION",
      operation: "notifee.channel",
      message:
        "notifee: Android needs a default notification channel, pass android.channel ({ id, name }).",
    });
  }

  return createNotificationAdapter<TSdk, never, Event>({
    native: sdk,
    descriptor: {
      id: "notifee",
      resources: [{ key: sdk, name: "chime.notifications" }],
      operations: [
        "permission.read",
        "permission.request",
        ...(os === "android" ? (["settings.open"] satisfies Operation[]) : []),
        "display",
        "schedule",
        "displayed.list",
        "displayed.dismiss",
        "scheduled.list",
        "scheduled.cancel",
        ...(os === "ios"
          ? (["badge.read", "badge.set"] satisfies Operation[])
          : []),
        "background",
      ],
      actions: { foreground: true, background: true, text: true },
    },
    acquire: (context) => {
      const reserved = [...context.definitions.values()].find((definition) =>
        definition.actions.some((action) => action.id === NATIVE.pressAction),
      );

      if (reserved !== undefined) {
        throw new ChimeError({
          code: "INVALID_CONFIGURATION",
          operation: "notifee.actions.reserved",
          message: `notifee: "${reserved.type}" declares an action named "${NATIVE.pressAction}", which Notifee reserves for pressing the notification body. Rename the action.`,
        });
      }

      let delegated = false;

      const handle = async (event: Event, background: boolean) => {
        const { notification } = event.detail;

        if (notification === undefined) {
          return;
        }

        const observation = getObservation(
          event,
          notification,
          context,
          "live",
        );

        const interaction = getInteraction(event, observation);

        if (background) {
          if (interaction !== null || event.type === NATIVE.delivered) {
            await context.sink.background(interaction ?? observation);
          }

          return;
        }

        if (interaction !== null) {
          context.sink.interaction(interaction);

          return;
        }

        if (event.type === NATIVE.delivered) {
          context.sink.foreground(observation);
        }
      };

      const report = () => {
        context.sink.error(
          new ChimeError({
            code: "NATIVE_REJECTION",
            operation: "notifee.event",
          }),
        );
      };

      context.cleanup(
        sdk.onForegroundEvent((event) => {
          handle(event, false).catch(report);
        }),
      );

      // On Android a press taken while the app is alive but not resumed goes to the
      // background slot, which the SDK keeps globally and cannot release. A retained
      // handler is fenced by the sink, which drops what a disposed runtime receives.
      if (context.active()) {
        sdk.onBackgroundEvent((event) =>
          handle(event, delegated).catch(report),
        );
      }

      const ready = async () => {
        if (channel !== undefined) {
          await sdk.createChannel({
            ...channel,
            importance: NATIVE.importance[channel.importance ?? "default"],
          });

          return;
        }

        const categories = [...context.definitions.values()].flatMap(
          getCategory,
        );

        // Notifee replaces every category the app registered, so an empty
        // list would erase the application's own.
        if (categories.length > 0) {
          await sdk.setNotificationCategories(categories);
        }
      };

      const submit = async (
        request: NativeNotificationRequest,
        trigger?: { at: number },
      ): Promise<NativeResult<NotificationRef>> => {
        const notification = getNotification(
          request,
          channel?.id,
          context.definitions,
        );

        const id =
          trigger === undefined
            ? await sdk.displayNotification(notification)
            : await sdk.createTriggerNotification(notification, {
                type: NATIVE.timestamp,
                timestamp: trigger.at,
              });

        return {
          status: "accepted",
          value: { ...request.ref, native: { id } },
        };
      };

      // On iOS the bridge leaves `notification` out of pending requests that
      // Notifee did not create, whatever its declarations say.
      const refs = (entries: Array<{ notification?: Notification }>) =>
        entries.flatMap((entry) => {
          const ref = decodeNotificationRef(entry.notification?.id, context);

          if (ref === null) {
            return [];
          }

          return [ref];
        });

      return {
        ready: ready(),
        background: async () => {
          delegated = true;
        },
        ports: {
          initial: async () => {
            const initial = await sdk.getInitialNotification();

            if (initial === null) {
              return null;
            }

            const event: Event = {
              type:
                initial.pressAction.id === NATIVE.pressAction
                  ? NATIVE.press
                  : NATIVE.action,
              detail: initial,
            };

            return getInteraction(
              event,
              getObservation(event, initial.notification, context, "initial"),
            );
          },
          permissions: {
            read: async () =>
              getPermission(await sdk.getNotificationSettings(), os),
            request: async (request) =>
              getPermission(await sdk.requestPermission(request), os),
            ...(os === "android"
              ? { settings: () => sdk.openNotificationSettings() }
              : {}),
          },
          display: (request) => submit(request),
          schedule: (request, trigger) => submit(request, trigger),
          displayed: {
            list: async () => ({
              refs: refs(await sdk.getDisplayedNotifications()),
              completeness: "complete",
            }),
            dismiss: async (ref) => {
              await sdk.cancelDisplayedNotification(String(ref.native.id));

              return { status: "accepted", value: undefined };
            },
          },
          scheduled: {
            list: async () => ({
              refs: refs(await sdk.getTriggerNotifications()),
              completeness: "complete",
            }),
            cancel: async (ref) => {
              await sdk.cancelTriggerNotification(String(ref.native.id));

              return { status: "accepted", value: undefined };
            },
          },
          ...(os === "ios"
            ? {
                badge: {
                  read: () => sdk.getBadgeCount(),
                  set: async (count: number) => {
                    await sdk.setBadgeCount(count);

                    return {
                      status: "accepted",
                      value: undefined,
                    } satisfies NativeResult<undefined>;
                  },
                },
              }
            : {}),
        },
      };
    },
  });
};
