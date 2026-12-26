import type { ForegroundInteractionOf } from "src/types/ForegroundInteractionOf";
import type { InteractionOf } from "src/types/InteractionOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { ValidatedInteraction } from "src/types/internal/ValidatedInteraction";

// Restores the schema's foreground variants, each notification type with its own action and input, which the loose input erases.
export function getForegroundInteraction<TSchema extends NotificationSchema>(
  interaction: InteractionOf<TSchema>,
): ForegroundInteractionOf<TSchema> | null;

export function getForegroundInteraction(
  interaction: ValidatedInteraction,
): ValidatedInteraction | null {
  if (
    interaction.kind === "dismiss" ||
    interaction.execution !== "foreground"
  ) {
    return null;
  }

  return interaction;
}
