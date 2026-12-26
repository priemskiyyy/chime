/**
 * Provider-specific endpoint families extend this routing contract.
 *
 * @example
 * ```ts
 * const endpoint: PushEndpoint = { provider: "firebase", kind: "fcm-token", value: "token" };
 * ```
 */
export type PushEndpoint = { provider: string; kind: string; value: string };
