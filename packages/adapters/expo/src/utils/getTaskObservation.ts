import type { NativeObservation, JsonValue } from "@priemskiyyy/chime";
import type { NotificationTaskPayload } from "expo-notifications";
import type { ExpoEvent } from "src/types/ExpoEvent";
import { getMessageOccurrence } from "src/utils/getMessageOccurrence";

const parseJson: (input: string) => JsonValue = JSON.parse;

export const getTaskObservation = (
  data: Exclude<NotificationTaskPayload, { actionIdentifier: string }>,
  eventId: string,
): NativeObservation<ExpoEvent> => {
  let payload: string | undefined;

  if (typeof data.data.chime === "string") {
    payload = data.data.chime;
  }

  if (
    payload === undefined &&
    // Null on Android when the message has no `body`, whatever Expo's type says.
    typeof data.data.dataString === "string" &&
    data.data.dataString.length <= 65_536
  ) {
    try {
      const decoded = parseJson(data.data.dataString);

      if (
        decoded !== null &&
        typeof decoded === "object" &&
        !Array.isArray(decoded) &&
        typeof decoded.chime === "string"
      ) {
        payload = decoded.chime;
      }
    } catch {
      payload = undefined;
    }
  }

  return {
    payload,
    native: data,
    content: {},
    ref: null,
    origin: "remote",
    occurrence: getMessageOccurrence(
      "messageId" in data ? data.messageId : undefined,
    ) ?? {
      id: eventId,
      confidence: "native",
    },
    provenance: "live",
    presentation:
      data.notification === null
        ? "application-controlled"
        : "provider-managed-uncontrolled",
    expires: null,
  };
};
