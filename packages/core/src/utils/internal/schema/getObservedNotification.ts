import type { NativeObservation } from "src/types/NativeObservation";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationRef } from "src/types/NotificationRef";

type Observed = { content: NotificationContent; ref: NotificationRef | null };

// Restores the notification's own per-type variants, which the spread in the implementation flattens.
export function getObservedNotification<TNotification extends Observed>(
  notification: TNotification,
  observation: NativeObservation,
): TNotification;

export function getObservedNotification(
  notification: Observed,
  observation: NativeObservation,
): Observed {
  return Object.freeze({
    ...notification,
    content: Object.freeze({ ...observation.content }),
    ref:
      observation.ref === null
        ? null
        : Object.freeze({
            ...observation.ref,
            native: Object.freeze({ ...observation.ref.native }),
          }),
  });
}
