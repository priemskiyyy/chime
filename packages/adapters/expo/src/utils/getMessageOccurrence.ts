import type { NativeObservation } from "@priemskiyyy/chime";

// The live notification and the background task both carry the FCM message id, so
// they must name one push the same way for the ledger to match them in either order.
export const getMessageOccurrence = (
  messageId: unknown,
): NativeObservation["occurrence"] => {
  if (typeof messageId !== "string" || messageId.length === 0) {
    return null;
  }

  return { id: JSON.stringify(["fcm", messageId]), confidence: "native" };
};
