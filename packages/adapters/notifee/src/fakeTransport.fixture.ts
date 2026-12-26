import { createNotificationAdapter } from "@priemskiyyy/chime";
import type {
  AdapterSink,
  PushEndpoint,
  RegistrationState,
} from "@priemskiyyy/chime";

const registered: RegistrationState<PushEndpoint> = {
  endpoints: [{ provider: "fake", kind: "token", value: "token-1" }],
  freshness: "current",
  subscription: "not-applicable",
};

export const fakeTransport = (
  onAcquire: (sink: AdapterSink) => void = () => undefined,
) => {
  const native = {};

  return createNotificationAdapter({
    native,
    descriptor: {
      id: "fcm",
      resources: [{ key: native, name: "chime.notifications" }],
      operations: ["push.register", "push.refresh"],
      actions: { foreground: false, background: false, text: false },
    },
    acquire: (context) => {
      onAcquire(context.sink);

      return {
        ready: Promise.resolve(undefined),
        ports: {
          push: {
            register: async () => registered,
            refresh: async () => registered,
          },
        },
      };
    },
  });
};
