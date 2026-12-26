import type { JsonValue } from "src/types/JsonValue";

/**
 * The versioned JSON a sender puts in the push data under `chime`, and the
 * runtime puts in a local notification. Audience metadata describes who the
 * notification is for; it does not authorize anything.
 *
 * @example
 * ```ts
 * const envelope: WireEnvelope = {
 *   v: 1,
 *   type: "reminder",
 *   event: { id: "event-1" },
 *   data: "break",
 * };
 * ```
 */
export type WireEnvelope = {
  /**
   * The protocol version.
   */
  v: 1;
  /**
   * The schema entry the data belongs to.
   */
  type: string;
  /**
   * Identifies the event that caused the notification.
   */
  event: { id: string };
  /**
   * The payload in the schema's input shape.
   */
  data: JsonValue;
  /**
   * When the sender created it.
   */
  created?: {
    /**
     * The instant, in epoch milliseconds.
     */
    at: number;
  };
  /**
   * When it stops being valid.
   */
  expires?: {
    /**
     * The instant, in epoch milliseconds.
     */
    at: number;
  };
  /**
   * Whom it is meant for.
   */
  audience?: { account?: { id: string }; user?: { id: string } };
};
