import type { RemoteMessage } from "@react-native-firebase/messaging";
import { vi } from "vitest";

import type { FirebaseLike } from "src/types/FirebaseLike";

/**
 * The modular functions of @react-native-firebase/messaging 26.4.0 the
 * adapter calls, over a bare `Messaging` stand-in. Every listener subscription
 * is counted until its unsubscribe runs, and, like the real module, a device
 * counts as registered for remote messages only once
 * `registerDeviceForRemoteMessages` resolved. `emit` calls the first listener
 * ever installed, also after its unsubscribe, as a retained native callback.
 *
 * It proves which SDK calls the adapter makes and with which arguments. It
 * does not model APNs, FCM or any device; the contracts pin its members to
 * the real SDK's.
 */
export const fakeFirebase = () => {
  let listeners = 0;
  let registered = false;

  const install = () => {
    listeners += 1;

    return () => {
      listeners -= 1;
    };
  };

  const sdk = {
    onMessage: vi.fn<FirebaseLike<object>["onMessage"]>(install),
    onNotificationOpenedApp:
      vi.fn<FirebaseLike<object>["onNotificationOpenedApp"]>(install),
    onTokenRefresh: vi.fn<FirebaseLike<object>["onTokenRefresh"]>(install),
    getInitialNotification: vi.fn<
      FirebaseLike<object>["getInitialNotification"]
    >(async () => null),
    setBackgroundMessageHandler:
      vi.fn<FirebaseLike<object>["setBackgroundMessageHandler"]>(),
    getToken: vi.fn<FirebaseLike<object>["getToken"]>(async () => "fcm-token"),
    hasPermission: vi.fn<FirebaseLike<object>["hasPermission"]>(async () => 1),
    requestPermission: vi.fn<FirebaseLike<object>["requestPermission"]>(
      async () => 1,
    ),
    registerDeviceForRemoteMessages: vi.fn<
      FirebaseLike<object>["registerDeviceForRemoteMessages"]
    >(async () => {
      registered = true;
    }),
    isDeviceRegisteredForRemoteMessages: vi.fn<
      FirebaseLike<object>["isDeviceRegisteredForRemoteMessages"]
    >(() => registered),
  } satisfies FirebaseLike<object>;

  const emit = {
    message: (message: RemoteMessage) => {
      sdk.onMessage.mock.calls[0]?.[1](message);
    },
    open: (message: RemoteMessage) => {
      sdk.onNotificationOpenedApp.mock.calls[0]?.[1](message);
    },
    token: (token: string) => {
      sdk.onTokenRefresh.mock.calls[0]?.[1](token);
    },
  };

  return { sdk, messaging: {}, emit, listeners: () => listeners };
};
