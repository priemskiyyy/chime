import type { Event } from "@notifee/react-native";
import type { NativeInteraction, NativeObservation } from "@priemskiyyy/chime";
import { NATIVE } from "src/utils/constants/native";

export const getInteraction = (
  event: Event,
  observation: NativeObservation<Event>,
): NativeInteraction<Event> | null => {
  if (event.type === NATIVE.dismissed) {
    return { ...observation, kind: "dismiss", action: null, input: undefined };
  }

  if (event.type === NATIVE.press) {
    return { ...observation, kind: "press", action: null, input: undefined };
  }

  if (event.type === NATIVE.action && event.detail.pressAction !== undefined) {
    return {
      ...observation,
      kind: "action",
      action: event.detail.pressAction.id,
      input: event.detail.input,
    };
  }

  return null;
};
