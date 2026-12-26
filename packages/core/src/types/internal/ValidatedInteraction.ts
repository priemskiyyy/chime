import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { InteractionVariant } from "src/types/internal/InteractionVariant";

export type ValidatedInteraction = NotificationOf<NotificationSchema> & {
  interaction: { id: string };
  captured: { at: number };
} & InteractionVariant;
