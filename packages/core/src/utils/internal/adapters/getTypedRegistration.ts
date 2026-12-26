import type { EndpointOf } from "src/types/EndpointOf";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { PushEndpoint } from "src/types/PushEndpoint";
import type { RegistrationState } from "src/types/RegistrationState";

// Restores the adapter's endpoint type on a registration state, which the sink carries loosely; only this adapter's own sink calls it.
export function getTypedRegistration<TAdapter extends NotificationAdapter>(
  adapter: TAdapter,
  state: RegistrationState<PushEndpoint>,
): RegistrationState<EndpointOf<TAdapter>>;

export function getTypedRegistration(
  _adapter: NotificationAdapter,
  state: RegistrationState<PushEndpoint>,
): RegistrationState<PushEndpoint> {
  return state;
}
