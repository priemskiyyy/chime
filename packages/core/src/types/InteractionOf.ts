import type { ActionsOf } from "src/types/ActionsOf";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { OutputOf } from "src/types/OutputOf";
import type { Flat } from "src/types/internal/Flat";

/**
 * What the person did to a notification: a flat union that narrows on `type`,
 * then on `action`, so `input` is the action's validated output. `captured.at`
 * is when the runtime saw it, in epoch milliseconds.
 *
 * @example
 * ```ts
 * type Interaction = InteractionOf<typeof schema>;
 * ```
 */
export type InteractionOf<TSchema extends NotificationSchema> = Flat<
  {
    [TName in Extract<keyof TSchema, string>]: NotificationOf<
      Pick<TSchema, TName>
    > & {
      interaction: { id: string };
      captured: { at: number };
    } & (
        | {
            kind: "press" | "dismiss";
            action: null;
            input: undefined;
            execution: "foreground";
          }
        | {
            [TAction in Extract<keyof ActionsOf<TSchema[TName]>, string>]: {
              kind: "action";
              action: TAction;
              input: ActionsOf<TSchema[TName]>[TAction] extends {
                input: infer TInput;
              }
                ? OutputOf<TInput>
                : undefined;
              execution: ActionsOf<TSchema[TName]>[TAction] extends {
                execution: infer TExecution extends "foreground" | "background";
              }
                ? TExecution
                : never;
            };
          }[Extract<keyof ActionsOf<TSchema[TName]>, string>]
      );
  }[Extract<keyof TSchema, string>]
>;
