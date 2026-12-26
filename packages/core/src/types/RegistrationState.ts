import type { PushEndpoint } from "src/types/PushEndpoint";

/**
 * Where a push can reach this device, and whether the address can be trusted
 * yet. Freshness and the provider's opt-in are independent of OS permission.
 *
 * @example
 * ```ts
 * const [endpoint] = chime.push.get().endpoints;
 * ```
 */
export type RegistrationState<TEndpoint extends PushEndpoint> = {
  /**
   * The addresses the provider issued, typed by the adapter.
   */
  endpoints: TEndpoint[];
  /**
   * `unknown` before any read, `current` when the SDK reported the
   * addresses, `stale` after a failed read.
   */
  freshness: "unknown" | "current" | "stale";
  /**
   * The provider's opt-in, such as OneSignal's; `not-applicable` for most.
   */
  subscription: "opted-in" | "opted-out" | "unknown" | "not-applicable";
};
