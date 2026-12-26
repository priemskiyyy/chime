import type { NotificationAction } from "src/types/NotificationAction";
import type { StandardSchema } from "src/types/StandardSchema";

/**
 * A validator with optional native action metadata.
 *
 * @example
 * ```ts
 * const definition = notification({ schema: z.string() });
 * ```
 */
export type NotificationDefinition<
  TValidator extends StandardSchema = StandardSchema,
  TActions extends Record<string, NotificationAction> = Record<
    string,
    NotificationAction
  >,
> = {
  schema: TValidator;
  actions?: TActions;
};
