import type { NotificationDefinition } from "src/types/NotificationDefinition";

/**
 * Preserves a notification's schema and literal action definitions.
 *
 * @example
 * ```ts
 * const reminder = notification({ schema: z.string() });
 * ```
 */
export const notification = <const TDefinition extends NotificationDefinition>(
  definition: TDefinition,
): TDefinition => definition;
