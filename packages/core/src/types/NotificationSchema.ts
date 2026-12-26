import type { NotificationDefinition } from "src/types/NotificationDefinition";
import type { StandardSchema } from "src/types/StandardSchema";

/**
 * Notification names mapped to validators or metadata definitions.
 *
 * @example
 * ```ts
 * const schema = { reminder: z.string() } satisfies NotificationSchema;
 * ```
 */
export type NotificationSchema = Record<
  string,
  StandardSchema | NotificationDefinition
>;
