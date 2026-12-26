import type { InputOf } from "src/types/InputOf";
import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { WireEnvelope } from "src/types/WireEnvelope";

/**
 * A notification the application presents itself, for `display` and
 * `schedule`. `type` selects the schema entry, and `data` is typed by it. The
 * runtime validates `data`, wraps it in the wire envelope and passes the
 * result to the adapter. The notification shows every action its type
 * declares.
 *
 * @example
 * ```ts
 * const result = await chime.display({
 *   id: "break",
 *   type: "reminder",
 *   data: "break",
 *   content: { title: "Take a break" },
 * });
 * ```
 */
export type LocalNotificationRequest<TSchema extends NotificationSchema> = {
  [TName in Extract<keyof TSchema, string>]: {
    /**
     * Your own identifier for this notification, 1 to 256 characters.
     * `displayed.dismiss` and `scheduled.cancel` take the notification back
     * by it.
     */
    id: string;
    /**
     * The schema entry this notification is an instance of.
     */
    type: TName;
    /**
     * The payload in the schema's input shape. It is validated before
     * anything reaches the SDK, and travels in the wire envelope.
     */
    data: InputOf<TSchema[TName]>;
    /**
     * The text the OS shows. At least a `title` or a `body` is required, and
     * the text is not part of `data`.
     */
    content: NotificationContent & ({ title: string } | { body: string });
    /**
     * Correlates the notification with the event that caused it. Defaults to
     * a generated id.
     */
    event?: { id: string };
    /**
     * When the notification stops being valid, as epoch milliseconds like
     * `Date.now()`. An interaction on it after that instant is dropped as
     * expired.
     */
    expires?: {
      /**
       * The instant, in epoch milliseconds.
       */
      at: number;
    };
    /**
     * Whom the notification is meant for. Informational: it does not
     * authorize anything.
     */
    audience?: NonNullable<WireEnvelope["audience"]>;
    /**
     * Android placement: the channel and the group the notification joins.
     */
    android?: NativeNotificationRequest["android"];
    /**
     * iOS placement: the thread the notification joins.
     */
    ios?: NativeNotificationRequest["ios"];
  };
}[Extract<keyof TSchema, string>];
