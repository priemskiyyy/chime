import type { PushSnapshot } from "@priemskiyyy/chime";

import { useObservableValue } from "src/hooks/internal/useObservableValue";
import { useChime } from "src/hooks/useChime";
import type { RegisteredEndpoint } from "src/types/Register";

const NO_ENDPOINTS: RegisteredEndpoint[] = [];

Object.freeze(NO_ENDPOINTS);

const UNINITIALIZED_PUSH: PushSnapshot<RegisteredEndpoint> = Object.freeze({
  status: "uninitialized",
  endpoints: NO_ENDPOINTS,
  freshness: "unknown",
  subscription: "unknown",
  checked: null,
  refreshing: false,
  error: null,
});

const getServerPush = (): PushSnapshot<RegisteredEndpoint> =>
  UNINITIALIZED_PUSH;

/**
 * Observes the push endpoints the registered adapter reports. It never
 * acquires an address: register from an explicit user action. On the server
 * and the hydrating render it reads `uninitialized` with no endpoints.
 *
 * @example
 * ```tsx
 * const push = usePushRegistration();
 * const token = push.endpoints[0]?.value;
 * ```
 */
export const usePushRegistration = (): PushSnapshot<RegisteredEndpoint> =>
  useObservableValue(useChime().push, getServerPush);
