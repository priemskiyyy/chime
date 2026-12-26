import type { OSNotification } from "react-native-onesignal";
import type { NativeObservation } from "@priemskiyyy/chime";

// Android's bridge writes a Java null as JS null where the declarations say a
// field is absent, so text is read by type rather than by presence.
export const getObservation = (
  notification: OSNotification,
  controlled: boolean,
): NativeObservation<OSNotification> => {
  const data = notification.additionalData;

  return {
    payload:
      data !== undefined && "chime" in data && typeof data.chime === "string"
        ? data.chime
        : undefined,
    content: {
      ...(typeof notification.body === "string"
        ? { body: notification.body }
        : {}),
      ...(typeof notification.title === "string"
        ? { title: notification.title }
        : {}),
      ...(typeof notification.subtitle === "string"
        ? { subtitle: notification.subtitle }
        : {}),
    },
    native: notification,
    ref: null,
    origin: "remote",
    occurrence: { id: notification.notificationId, confidence: "heuristic" },
    provenance: "live",
    presentation: controlled
      ? "provider-controlled"
      : "provider-managed-uncontrolled",
    expires: null,
  };
};
