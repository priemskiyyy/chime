/**
 * A routing address OneSignal reported. The subscription ID and the native
 * push token are separate endpoint families, so neither stands in for the other.
 *
 * @example
 * ```ts
 * const endpoints = chime.push.get().endpoints;
 * const subscription = endpoints.find(({ kind }) => kind === "subscription-id");
 * ```
 */
export type OneSignalEndpoint = {
  provider: "onesignal";
  kind: "subscription-id" | "native-token";
  value: string;
};
