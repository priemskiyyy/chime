import { vi } from "vitest";
import type { Event, NotificationSettings } from "@notifee/react-native";

import type { NotifeeLike } from "src/types/NotifeeLike";

export const notificationSettings: NotificationSettings = {
  authorizationStatus: 1,
  android: { alarm: 1 },
  web: {},
  ios: {
    alert: 1,
    badge: 1,
    criticalAlert: 0,
    showPreviews: 1,
    sound: 1,
    carPlay: 1,
    lockScreen: 1,
    announcement: 0,
    notificationCenter: 1,
    inAppNotificationSettings: 0,
    authorizationStatus: 1,
  },
};

export const withAuthorization = (
  authorizationStatus: NotificationSettings["authorizationStatus"],
): NotificationSettings => ({
  ...notificationSettings,
  authorizationStatus,
  ios: { ...notificationSettings.ios, authorizationStatus },
});

export const messages = { id: "messages", name: "Messages" };

export const wire = (id: string, type = "message", data = "hello") =>
  JSON.stringify({ v: 1, type, event: { id }, data });

export const remote = (id: string, event = id) => ({
  id,
  data: { chime: wire(event) },
});

export const fakeNotifee = () => {
  let listeners = 0;

  const sdk = {
    onForegroundEvent: vi.fn<NotifeeLike["onForegroundEvent"]>(() => {
      listeners += 1;

      return () => {
        listeners -= 1;
      };
    }),
    onBackgroundEvent: vi.fn<NotifeeLike["onBackgroundEvent"]>(),
    getInitialNotification: vi.fn<NotifeeLike["getInitialNotification"]>(
      async () => null,
    ),
    getNotificationSettings: vi.fn<NotifeeLike["getNotificationSettings"]>(
      async () => notificationSettings,
    ),
    requestPermission: vi.fn<NotifeeLike["requestPermission"]>(
      async () => notificationSettings,
    ),
    openNotificationSettings: vi.fn<NotifeeLike["openNotificationSettings"]>(
      async () => undefined,
    ),
    displayNotification: vi.fn<NotifeeLike["displayNotification"]>(
      async (notification) => notification.id ?? "native",
    ),
    createTriggerNotification: vi.fn<NotifeeLike["createTriggerNotification"]>(
      async (notification) => notification.id ?? "native",
    ),
    getDisplayedNotifications: vi.fn<NotifeeLike["getDisplayedNotifications"]>(
      async () => [],
    ),
    getTriggerNotifications: vi.fn<NotifeeLike["getTriggerNotifications"]>(
      async () => [],
    ),
    cancelDisplayedNotification: vi.fn<
      NotifeeLike["cancelDisplayedNotification"]
    >(async () => undefined),
    cancelTriggerNotification: vi.fn<NotifeeLike["cancelTriggerNotification"]>(
      async () => undefined,
    ),
    getBadgeCount: vi.fn<NotifeeLike["getBadgeCount"]>(async () => 0),
    setBadgeCount: vi.fn<NotifeeLike["setBadgeCount"]>(async () => undefined),
    createChannel: vi.fn<NotifeeLike["createChannel"]>(
      async (channel) => channel.id,
    ),
    setNotificationCategories: vi.fn<NotifeeLike["setNotificationCategories"]>(
      async () => undefined,
    ),
  } satisfies NotifeeLike;

  return {
    sdk,
    listeners: () => listeners,
    foreground: (event: Event) => {
      sdk.onForegroundEvent.mock.calls.at(-1)?.[0](event);
    },
    background: async (event: Event) => {
      await sdk.onBackgroundEvent.mock.calls.at(-1)?.[0](event);
    },
  };
};
