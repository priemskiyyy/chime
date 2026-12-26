import type { InteractionOf } from "src/types/InteractionOf";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";

/**
 * What a background handler receives: `received` for a push that arrived while
 * the application was headless, and `action` for a press of a button the
 * schema declares with `execution: "background"`.
 *
 * @example
 * ```ts
 * if (event.kind === "received") { reconcile(event.notification); }
 * ```
 */
export type BackgroundEvent<TSchema extends NotificationSchema> =
  | { kind: "received"; notification: NotificationOf<TSchema> }
  | {
      kind: "action";
      interaction: Extract<InteractionOf<TSchema>, { execution: "background" }>;
    };
