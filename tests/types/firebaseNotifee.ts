import type Notifee from "@notifee/react-native";
import { Chime, combine } from "@priemskiyyy/chime";
import type { ExecutionContext, ObservableValue } from "@priemskiyyy/chime";
import { firebase } from "@priemskiyyy/chime-firebase";
import { notifee } from "@priemskiyyy/chime-notifee";
import type * as Messaging from "@react-native-firebase/messaging";
import { expectTypeOf } from "vitest";

import { schema } from "tests/types/schema";

/** Call after the host initializes its SDKs; register background work at entry scope. */
export const firebaseNotifee = (options: {
  firebase: typeof Messaging;
  messaging: ReturnType<typeof Messaging.getMessaging>;
  notifee: typeof Notifee;
  platform: "ios" | "android";
  execution: ObservableValue<ExecutionContext>;
}) => {
  const chime = new Chime({
    namespace: "messages",
    schema,
    execution: options.execution,
    adapter: combine({
      transport: firebase({
        sdk: options.firebase,
        messaging: options.messaging,
        platform: options.platform,
      }),
      presenter: notifee({
        sdk: options.notifee,
        platform: options.platform,
        android: { channel: { id: "messages", name: "Messages" } },
      }),
    }),
    foreground: () => ({ action: "present" }),
  });

  // The pair keeps the transport's endpoint family and both SDK handles.
  expectTypeOf(chime.push.get().endpoints[0]?.provider).toEqualTypeOf<
    "firebase" | undefined
  >();

  const { native } = chime;

  if (native.status === "available") {
    expectTypeOf(native.adapter).toHaveProperty("transport");
    expectTypeOf(native.adapter).toHaveProperty("presenter");
  }

  return chime;
};
