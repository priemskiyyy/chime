import type { InteractionOf } from "src/types/InteractionOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { Flat } from "src/types/internal/Flat";

/**
 * The interactions a registered consumer receives: presses and declared
 * foreground actions. Background actions go to the background handler and
 * never appear here.
 *
 * @example
 * ```ts
 * type Handled = ForegroundInteractionOf<typeof schema>;
 * ```
 */
export type ForegroundInteractionOf<TSchema extends NotificationSchema> = Flat<
  Extract<InteractionOf<TSchema>, { execution: "foreground" }> & {
    kind: "press" | "action";
    execution: "foreground";
  }
>;
