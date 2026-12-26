import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationRef } from "src/types/NotificationRef";

/**
 * One SDK callback, as an adapter reports it: where it came from, who owns
 * its presentation, and the SDK's own event. Tests build one to drive a mock
 * by hand.
 *
 * @example
 * ```ts
 * type Observation = NativeObservation<FirebaseRemoteMessage>;
 * ```
 */
export type NativeObservation<TNative = object> = {
  /**
   * The envelope string from the push data, or `undefined` when there is
   * none.
   */
  payload: string | undefined;
  /**
   * The text the OS shows or showed.
   */
  content: NotificationContent;
  /**
   * The SDK's own event, with its concrete type.
   */
  native: TNative;
  /**
   * The reference of the application's own notification, or `null`.
   */
  ref: NotificationRef | null;
  /**
   * `local` for a notification the application scheduled or displayed. With a
   * `ref` it marks the application's own notification, even one from an
   * earlier process, and the foreground policy is never asked about it.
   */
  origin: "local" | "remote" | "unknown";
  /**
   * Identifies the delivery so a repeat is dropped, or `null` when nothing
   * identifies it and every sighting counts.
   */
  occurrence: {
    id: string;
    /**
     * How far to trust the id. `native` is an id the SDK or provider gives
     * each delivery, such as a message id. `correlated` is built by the
     * adapter from fields that identify the delivery, such as an identifier
     * and a date. Both count as a repeat for a day. `heuristic` is a guess,
     * such as a notification id the application may reuse: it matches only
     * the same delivery reported through another path within about two
     * seconds, or the launch notification read again.
     */
    confidence: "native" | "correlated" | "heuristic";
  } | null;
  /**
   * `initial` for the notification that launched the app, `live` otherwise.
   */
  provenance: "live" | "initial";
  /**
   * Who decides whether the OS shows it: the provider, the application, or
   * nobody the runtime can tell.
   */
  presentation:
    | "provider-controlled"
    | "application-controlled"
    | "provider-managed-uncontrolled"
    | "unknown";
  /**
   * The OS's own expiry, or `null`.
   */
  expires: {
    /**
     * The instant, in epoch milliseconds.
     */
    at: number;
  } | null;
};
