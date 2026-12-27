import type { AdapterContext, NativeInteraction } from "@priemskiyyy/chime";
import type { NotificationResponse } from "expo-notifications";
import type { ExpoEndpoint } from "src/types/ExpoEndpoint";
import type { ExpoEvent } from "src/types/ExpoEvent";
import { getObservation } from "src/utils/getObservation";

export const getInteraction = (
  response: NotificationResponse,
  defaultAction: string,
  context: AdapterContext<ExpoEndpoint, ExpoEvent>,
  provenance: "live" | "initial",
): NativeInteraction<ExpoEvent> => {
  const observation = {
    ...getObservation(response.notification, context, provenance),
    native: response,
    expires: null,
    occurrence: {
      id: JSON.stringify([
        response.notification.request.identifier,
        response.notification.date,
      ]),
      confidence: "heuristic",
    } satisfies NativeInteraction<ExpoEvent>["occurrence"],
  };

  if (response.actionIdentifier === defaultAction) {
    return { ...observation, kind: "press", action: null, input: undefined };
  }

  return {
    ...observation,
    kind: "action",
    action: response.actionIdentifier,
    input: response.userText,
  };
};
