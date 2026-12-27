import type { Flat } from "src/types/internal/Flat";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationRef } from "src/types/NotificationRef";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { OutputOf } from "src/types/OutputOf";
import type { WireEnvelope } from "src/types/WireEnvelope";

/**
 * The validated notification for each name in a schema, as one union that
 * narrows on `type`: `data` is the schema's output, so a transform has
 * already run. Timestamps `expires.at` and `created.at` are epoch
 * milliseconds.
 *
 * @example
 * ```ts
 * type Notification = NotificationOf<typeof schema>;
 * ```
 */
export type NotificationOf<TSchema extends NotificationSchema> = Flat<
  {
    [TName in Extract<keyof TSchema, string>]: {
      type: TName;
      data: OutputOf<TSchema[TName]>;
      event: { id: string };
      content: NotificationContent;
      ref: NotificationRef | null;
      /**
       * When the sender says it stops being valid, or `null`.
       */
      expires: {
        /**
         * The instant, in epoch milliseconds.
         */
        at: number;
      } | null;
      /**
       * When the sender says it was created, or `null`.
       */
      created: {
        /**
         * The instant, in epoch milliseconds.
         */
        at: number;
      } | null;
      audience: NonNullable<WireEnvelope["audience"]> | null;
    };
  }[Extract<keyof TSchema, string>]
>;
