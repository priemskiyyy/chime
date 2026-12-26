import type { Event, Notification } from "@notifee/react-native";
import { decodeNotificationRef } from "@priemskiyyy/chime";
import type { NativeObservation } from "@priemskiyyy/chime";

export const getObservation = (
  event: Event,
  notification: Notification,
  identity: { namespace: string; owner: string },
  provenance: "live" | "initial",
): NativeObservation<Event> => {
  const ref = decodeNotificationRef(notification.id, identity);

  return {
    payload:
      typeof notification.data?.chime === "string"
        ? notification.data.chime
        : undefined,
    content: {
      ...(notification.title === undefined
        ? {}
        : { title: notification.title }),
      ...(notification.body === undefined ? {} : { body: notification.body }),
      ...(notification.subtitle === undefined
        ? {}
        : { subtitle: notification.subtitle }),
    },
    native: event,
    ref,
    origin: ref === null ? "unknown" : "local",
    occurrence:
      notification.id === undefined
        ? null
        : { id: notification.id, confidence: "heuristic" },
    provenance,
    presentation: "provider-managed-uncontrolled",
    expires: null,
  };
};
