import { vi } from "vitest";
import type {
  NotificationClickResult,
  OSNotification,
  PushSubscriptionChangedState,
} from "react-native-onesignal";
import type { OneSignalLike } from "src/types/OneSignalLike";

export const fakeOneSignal = () => {
  let listeners = 0;

  const add = () => {
    listeners += 1;
  };

  const remove = () => {
    listeners -= 1;
  };

  const display = vi.fn();

  const notification: OSNotification = {
    notificationId: "remote",
    title: "Hello",
    body: "World",
    rawPayload: {},
    additionalData: {
      chime: '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}',
    },
    display,
  };

  const sdk = {
    Notifications: {
      addEventListener:
        vi.fn<OneSignalLike["Notifications"]["addEventListener"]>(add),
      removeEventListener:
        vi.fn<OneSignalLike["Notifications"]["removeEventListener"]>(remove),
      getPermissionAsync: vi.fn(async () => true),
      requestPermission: vi.fn(async () => true),
      canRequestPermission: vi.fn(async () => false),
      permissionNative: vi.fn<
        OneSignalLike["Notifications"]["permissionNative"]
      >(async () => 2),
    },
    User: {
      pushSubscription: {
        addEventListener:
          vi.fn<OneSignalLike["User"]["pushSubscription"]["addEventListener"]>(
            add,
          ),
        removeEventListener:
          vi.fn<
            OneSignalLike["User"]["pushSubscription"]["removeEventListener"]
          >(remove),
        getIdAsync: vi.fn<
          OneSignalLike["User"]["pushSubscription"]["getIdAsync"]
        >(async () => "subscription"),
        getTokenAsync: vi.fn<
          OneSignalLike["User"]["pushSubscription"]["getTokenAsync"]
        >(async () => "native-token"),
        getOptedInAsync: vi.fn(async () => false),
      },
    },
  } satisfies OneSignalLike;

  // Native can still hold a handler it was asked to remove, so the deliveries
  // below reach every handler ever added and leave the fencing to the adapter.
  const foreground = () => {
    const event = {
      notification,
      getNotification: () => notification,
      preventDefault: vi.fn(),
    };

    for (const [name, handler] of sdk.Notifications.addEventListener.mock
      .calls) {
      if (name === "foregroundWillDisplay") {
        handler(event);
      }
    }

    return event;
  };

  const click = (result: NotificationClickResult = {}) => {
    for (const [name, handler] of sdk.Notifications.addEventListener.mock
      .calls) {
      if (name === "click") {
        handler({ notification, result });
      }
    }
  };

  const change = (state: PushSubscriptionChangedState) => {
    for (const [, handler] of sdk.User.pushSubscription.addEventListener.mock
      .calls) {
      handler(state);
    }
  };

  // The Android bridge writes a Java null as JS null where the declarations say undefined.
  const nullify = (target: object, key: string) => {
    Object.defineProperty(target, key, {
      value: null,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  };

  const defer = <TValue>() => {
    let resolve: (value: TValue) => void = () => undefined;

    const promise = new Promise<TValue>((done) => {
      resolve = done;
    });

    return { promise, resolve };
  };

  const settle = () =>
    new Promise<undefined>((resolve) => {
      setTimeout(() => resolve(undefined), 0);
    });

  return {
    sdk,
    notification,
    display,
    foreground,
    click,
    change,
    nullify,
    defer,
    settle,
    listeners: () => listeners,
  };
};
