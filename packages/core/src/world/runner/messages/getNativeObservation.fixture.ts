import type { NativeObservation } from "src/types/NativeObservation";
import { getMessageData } from "src/world/runner/messages/getMessageData.fixture";

export const getNativeObservation = (
  index: number,
  occurrence: string,
): NativeObservation => ({
  payload: JSON.stringify({
    v: 1,
    type: "message",
    event: { id: `event-${index}` },
    data: getMessageData(index),
  }),
  content: { title: `t${index}` },
  native: {},
  ref: null,
  origin: "remote",
  occurrence: { id: occurrence, confidence: "native" },
  provenance: "live",
  presentation: "application-controlled",
  expires: null,
});
