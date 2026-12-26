import type {
  Chime,
  ForegroundInteractionOf,
  NotificationAdapter,
  NotificationSchema,
} from "@priemskiyyy/chime";

import type { Register } from "src/types/Register";
import type { RegisterMissing } from "src/types/RegisterMissing";

/**
 * The interaction the registered Chime hands its consumer, narrowing on
 * `type`, then `action`, then `input`. Until a Chime is registered it also
 * carries the line that says how to register one. Use it to type a handler
 * written outside `useNotificationConsumer`.
 *
 * @example
 * ```ts
 * const handleInteraction = (interaction: RegisteredInteraction) => {
 *   if (interaction.type === "message" && interaction.action === "reply") {
 *     console.log(interaction.input);
 *   }
 * };
 * ```
 */
export type RegisteredInteraction = Register extends {
  chime: Chime<infer TSchema, NotificationAdapter>;
}
  ? ForegroundInteractionOf<TSchema>
  : ForegroundInteractionOf<NotificationSchema> | RegisterMissing;
