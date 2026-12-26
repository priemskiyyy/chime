import { ChimeError } from "src/utils/ChimeError";
import type { InteractionOf } from "src/types/InteractionOf";
import type { InteractionVariant } from "src/types/internal/InteractionVariant";
import type { ValidatedInteraction } from "src/types/internal/ValidatedInteraction";
import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { ValidationResult } from "src/types/ValidationResult";
import { getAction } from "src/utils/internal/schema/getAction";
import { validateWithSchema } from "src/utils/internal/schema/validateWithSchema";

const invalid = (operation: string): ValidationResult<never> => ({
  status: "invalid",
  error: new ChimeError({ code: "INVALID_ACTION", operation }),
});

// Restores the schema's per-type, per-action interaction variants, which a lookup by name and action erases.
export function getInteraction<TSchema extends NotificationSchema>(
  schema: TSchema,
  notification: NotificationOf<TSchema>,
  observation: NativeInteraction,
  identity: { id: string; timestamp: number },
): ValidationResult<InteractionOf<TSchema>>;

export function getInteraction(
  schema: NotificationSchema,
  notification: NotificationOf<NotificationSchema>,
  observation: NativeInteraction,
  identity: { id: string; timestamp: number },
): ValidationResult<ValidatedInteraction> {
  const common = {
    ...notification,
    interaction: Object.freeze({ id: identity.id }),
    captured: Object.freeze({ at: identity.timestamp }),
  };

  const valid = (
    variant: InteractionVariant,
  ): ValidationResult<ValidatedInteraction> => ({
    status: "valid",
    value: Object.freeze({ ...common, ...variant }),
  });

  if (observation.kind !== "action") {
    return valid({
      kind: observation.kind,
      action: null,
      input: undefined,
      execution: "foreground",
    });
  }

  const action = getAction(schema, notification.type, observation.action);

  if (action === undefined) {
    return invalid("interaction.action");
  }

  if (action.input === undefined) {
    if (observation.input !== undefined) {
      return invalid("interaction.input");
    }

    return valid({
      kind: "action",
      action: observation.action,
      input: undefined,
      execution: action.execution,
    });
  }

  if (observation.input === undefined) {
    return invalid("interaction.input");
  }

  const result = validateWithSchema(action.input, observation.input);

  if (result.status === "invalid") {
    return result;
  }

  return valid({
    kind: "action",
    action: observation.action,
    input: result.value,
    execution: action.execution,
  });
}
