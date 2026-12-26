import type { NativeEventOf } from "src/types/NativeEventOf";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NotificationAdapter } from "src/types/NotificationAdapter";

// Restores the adapter's SDK event type on an observation, which the sink carries as `object`; only this adapter feeds it.
export function getTypedObservation<TAdapter extends NotificationAdapter>(
  adapter: TAdapter,
  observation: NativeObservation,
): NativeObservation<NativeEventOf<TAdapter>>;

export function getTypedObservation(
  _adapter: NotificationAdapter,
  observation: NativeObservation,
): NativeObservation {
  return observation;
}
