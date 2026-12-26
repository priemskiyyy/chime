/**
 * Expo service tokens and native APNs or FCM tokens keep their routing
 * identity, so a backend can tell which service to send through.
 *
 * @example
 * ```ts
 * const endpoint: ExpoEndpoint = {
 *   provider: "expo",
 *   kind: "expo-token",
 *   value: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
 * };
 * ```
 */
export type ExpoEndpoint = {
  provider: "expo";
  kind: "expo-token" | "apns-token" | "fcm-token";
  value: string;
};
