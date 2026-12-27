import type { ActionsOf } from "src/types/ActionsOf";
import type { InputOf } from "src/types/InputOf";
import type { Flat } from "src/types/internal/Flat";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationSchema } from "src/types/NotificationSchema";

/**
 * The person uses one of a notification's buttons, typed by the schema:
 * `action` is one the notification declares, and `input` is the typed reply
 * text, required for a text action and refused for any other.
 *
 * @example
 * ```ts
 * const mock = createMockAdapter({ schema });
 *
 * mock.act({
 *   type: "message",
 *   data: { conversation: { id: "c1" } },
 *   action: "reply",
 *   input: "On my way",
 * });
 * ```
 */
export type MockAction<TSchema extends NotificationSchema> = Flat<
  {
    [TName in Extract<keyof TSchema, string>]: {
      [TAction in Extract<keyof ActionsOf<TSchema[TName]>, string>]: {
        type: TName;
        data: InputOf<TSchema[TName]>;
        action: TAction;
        content?: NotificationContent;
      } & (ActionsOf<TSchema[TName]>[TAction] extends { input: object }
        ? { input: string }
        : { input?: never });
    }[Extract<keyof ActionsOf<TSchema[TName]>, string>];
  }[Extract<keyof TSchema, string>]
>;
