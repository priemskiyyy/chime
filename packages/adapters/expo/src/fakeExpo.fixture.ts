import type {
  AdapterContext,
  AdapterSink,
  NativeDefinition,
  NativeDefinitions,
  NativeNotificationRequest,
} from "@priemskiyyy/chime";
import type {
  FirebaseRemoteMessage,
  Notification,
  NotificationPermissionsStatus,
} from "expo-notifications";
import type { ExpoEndpoint } from "src/types/ExpoEndpoint";
import type { ExpoEvent } from "src/types/ExpoEvent";
import type { ExpoLike } from "src/types/ExpoLike";
import { vi } from "vitest";

export const fakeExpoRemoteMessage = (
  messageId: string | null,
  data: Record<string, string> = {},
): FirebaseRemoteMessage => ({
  collapseKey: null,
  data,
  from: null,
  messageId,
  messageType: null,
  originalPriority: 2,
  priority: 2,
  sentTime: 1000,
  to: null,
  ttl: 0,
  notification: null,
});

// `image` is new in Expo SDK 58. As a value of its own this fits the types of 57 too.
const CONTENT = {
  title: "Hello",
  body: "World",
  subtitle: null,
  sound: null,
  categoryIdentifier: null,
  image: null,
  threadIdentifier: null,
  data: {
    chime: '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}',
  },
};

export const fakeExpoNotification = (
  id = "remote",
  messageId?: string,
): Notification => ({
  date: 1000,
  request: {
    identifier: id,
    trigger:
      messageId === undefined
        ? null
        : { type: "push", remoteMessage: fakeExpoRemoteMessage(messageId) },
    content: CONTENT,
  },
});

type FakePermissions = {
  status?: string;
  granted?: boolean;
  canAskAgain?: boolean;
  ios?: { status: number } & Record<string, number | boolean | null>;
};

// SDK enums are represented by their documented JSON values in this fixture.
export function fakeExpoPermissions(
  overrides?: FakePermissions,
): NotificationPermissionsStatus;

export function fakeExpoPermissions(overrides: FakePermissions = {}): {
  status: string;
  granted: boolean;
  canAskAgain: boolean;
  expires: "never" | number;
  ios?: { status: number } & Record<string, number | boolean | null>;
} {
  return {
    status: "granted",
    granted: true,
    canAskAgain: true,
    expires: "never",
    ...overrides,
  };
}

export const fakeExpo = () => {
  let listeners = 0;

  const install = () => {
    listeners += 1;

    return {
      remove: () => {
        listeners -= 1;
      },
    };
  };

  const sdk = {
    DEFAULT_ACTION_IDENTIFIER: "expo.modules.notifications.actions.DEFAULT",
    addNotificationReceivedListener:
      vi.fn<ExpoLike["addNotificationReceivedListener"]>(install),
    addNotificationResponseReceivedListener:
      vi.fn<ExpoLike["addNotificationResponseReceivedListener"]>(install),
    addPushTokenListener: vi.fn<ExpoLike["addPushTokenListener"]>(install),
    setNotificationHandler: vi.fn<ExpoLike["setNotificationHandler"]>(),
    getLastNotificationResponseAsync: vi.fn<
      ExpoLike["getLastNotificationResponseAsync"]
    >(async () => null),
    getPermissionsAsync: vi.fn<ExpoLike["getPermissionsAsync"]>(async () =>
      fakeExpoPermissions(),
    ),
    requestPermissionsAsync: vi.fn<ExpoLike["requestPermissionsAsync"]>(
      async () => fakeExpoPermissions(),
    ),
    getDevicePushTokenAsync: vi.fn<ExpoLike["getDevicePushTokenAsync"]>(
      async () => ({ type: "ios", data: "apns" }),
    ),
    getExpoPushTokenAsync: vi.fn<ExpoLike["getExpoPushTokenAsync"]>(
      async () => ({ type: "expo", data: "expo-token" }),
    ),
    scheduleNotificationAsync: vi.fn<ExpoLike["scheduleNotificationAsync"]>(
      async (request) => request.identifier ?? "native",
    ),
    getPresentedNotificationsAsync: vi.fn<
      ExpoLike["getPresentedNotificationsAsync"]
    >(async () => []),
    dismissNotificationAsync: vi.fn<ExpoLike["dismissNotificationAsync"]>(
      async () => undefined,
    ),
    getAllScheduledNotificationsAsync: vi.fn<
      ExpoLike["getAllScheduledNotificationsAsync"]
    >(async () => []),
    cancelScheduledNotificationAsync: vi.fn<
      ExpoLike["cancelScheduledNotificationAsync"]
    >(async () => undefined),
    getBadgeCountAsync: vi.fn<ExpoLike["getBadgeCountAsync"]>(async () => 0),
    setBadgeCountAsync: vi.fn<ExpoLike["setBadgeCountAsync"]>(async () => true),
    setNotificationChannelAsync: vi.fn<ExpoLike["setNotificationChannelAsync"]>(
      async () => null,
    ),
    setNotificationCategoryAsync: vi.fn<
      ExpoLike["setNotificationCategoryAsync"]
    >(async (identifier, actions) => ({ identifier, actions })),
    registerTaskAsync: vi.fn<ExpoLike["registerTaskAsync"]>(async () => null),
  } satisfies ExpoLike;

  return { sdk, listeners: () => listeners };
};

type ExpoSink = AdapterSink<ExpoEndpoint, ExpoEvent>;

export const fakeExpoContext = (
  options: {
    owner?: string;
    namespace?: string;
    definitions?: NativeDefinitions;
  } = {},
) => {
  const cleanups: (() => void)[] = [];
  const state = { active: true };

  const sink = {
    interaction: vi.fn<ExpoSink["interaction"]>(),
    foreground: vi.fn<ExpoSink["foreground"]>(() => "delegate-original"),
    background: vi.fn<ExpoSink["background"]>(async () => undefined),
    registration: vi.fn<ExpoSink["registration"]>(),
    error: vi.fn<ExpoSink["error"]>(),
  } satisfies ExpoSink;

  const context: AdapterContext<ExpoEndpoint, ExpoEvent> = {
    namespace: options.namespace ?? "app",
    owner: options.owner ?? "expo",
    definitions: options.definitions ?? new Map<string, NativeDefinition>(),
    now: () => 1000,
    active: () => state.active,
    cleanup: (cleanup) => {
      if (!state.active) {
        cleanup();

        return;
      }

      cleanups.push(cleanup);
    },
    sink,
  };

  const dispose = () => {
    state.active = false;

    for (const cleanup of cleanups.splice(0).reverse()) {
      cleanup();
    }
  };

  return { context, sink, dispose };
};

export const fakeExpoRequest = (
  overrides: Partial<NativeNotificationRequest> = {},
): NativeNotificationRequest => ({
  type: "message",
  ref: {
    namespace: "app",
    owner: "expo",
    id: "reminder",
    native: { id: 'chime:1:["app","expo","reminder"]' },
  },
  envelope: '{"v":1,"type":"message"}',
  content: { title: "Hello" },
  actions: [],
  android: {},
  ios: {},
  ...overrides,
});

export const wait = (ms: number) =>
  new Promise<undefined>((resolve) => {
    setTimeout(() => resolve(undefined), ms);
  });
