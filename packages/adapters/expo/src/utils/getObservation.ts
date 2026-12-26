import type { Notification } from "expo-notifications";
import { decodeNotificationRef } from "@priemskiyyy/chime";
import type { AdapterContext, NativeObservation } from "@priemskiyyy/chime";
import type { ExpoEndpoint } from "src/types/ExpoEndpoint";
import type { ExpoEvent } from "src/types/ExpoEvent";
import { getEnvelope } from "src/utils/getEnvelope";
import { getMessageOccurrence } from "src/utils/getMessageOccurrence";

const getMessageId = (trigger: Notification["request"]["trigger"]) => {
  if (trigger === null || !("type" in trigger) || trigger.type !== "push") {
    return undefined;
  }

  return trigger.remoteMessage?.messageId;
};

export const getObservation = (
  notification: Notification,
  context: AdapterContext<ExpoEndpoint, ExpoEvent>,
  provenance: "live" | "initial",
): NativeObservation<ExpoEvent> => {
  const { content, trigger } = notification.request;

  const ref = decodeNotificationRef(notification.request.identifier, {
    namespace: context.namespace,
    owner: context.owner,
  });

  return {
    payload: getEnvelope(notification),
    content: {
      ...(content.title === null ? {} : { title: content.title }),
      ...(content.body === null ? {} : { body: content.body }),
      ...(content.subtitle === null ? {} : { subtitle: content.subtitle }),
    },
    native: notification,
    ref,
    origin: ref === null ? "remote" : "local",
    occurrence: getMessageOccurrence(getMessageId(trigger)) ?? {
      id: JSON.stringify([notification.request.identifier, notification.date]),
      confidence: "correlated",
    },
    provenance,
    presentation: "provider-controlled",
    expires: { at: context.now() + 2500 },
  };
};
