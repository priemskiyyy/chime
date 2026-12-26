import type { RemoteMessage } from "@react-native-firebase/messaging";
import type { NativeObservation } from "@priemskiyyy/chime";

export const getObservation = (
  message: RemoteMessage,
  provenance: "live" | "initial",
): NativeObservation<RemoteMessage> => ({
  payload:
    typeof message.data?.chime === "string" ? message.data.chime : undefined,
  content: {
    ...(message.notification?.title === undefined
      ? {}
      : { title: message.notification.title }),
    ...(message.notification?.body === undefined
      ? {}
      : { body: message.notification.body }),
  },
  native: message,
  ref: null,
  origin: "remote",
  occurrence:
    message.messageId === undefined
      ? null
      : { id: message.messageId, confidence: "native" },
  provenance,
  presentation:
    message.notification === undefined
      ? "application-controlled"
      : "provider-managed-uncontrolled",
  expires: null,
});
