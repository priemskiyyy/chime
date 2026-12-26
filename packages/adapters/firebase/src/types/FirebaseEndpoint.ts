/**
 * An FCM registration token: the address a backend sends push messages to. It
 * is never an APNs token or a user identifier.
 *
 * @example
 * ```ts
 * const endpoint: FirebaseEndpoint = {
 *   provider: "firebase",
 *   kind: "fcm-token",
 *   value: token,
 * };
 * ```
 */
export type FirebaseEndpoint = {
  provider: "firebase";
  kind: "fcm-token";
  value: string;
};
