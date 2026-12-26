import type { InteractionOf } from "src/types/InteractionOf";
import type { ValidatedInteraction } from "src/types/internal/ValidatedInteraction";
import type { NotificationSchema } from "src/types/NotificationSchema";

// Restores the schema's background action variants: `Extract` cannot narrow a mapped generic union, but the validated `execution` can.
export function getBackgroundAction<TSchema extends NotificationSchema>(
  interaction: InteractionOf<TSchema>,
): Extract<InteractionOf<TSchema>, { execution: "background" }> | null;

export function getBackgroundAction(
  interaction: ValidatedInteraction,
): ValidatedInteraction | null {
  if (interaction.execution !== "background") {
    return null;
  }

  return interaction;
}
