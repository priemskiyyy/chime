import type { NotificationContent } from "src/types/NotificationContent";

/**
 * The `foreground` policy's answer for one notification that arrived while
 * the application is in front: `present` shows it, `suppress` shows nothing
 * and `delegate` leaves it to the SDK's own behavior.
 *
 * A data-only message carries no text, so `present` may bring the `content`
 * to show. Each field of it replaces the message's own, and the result needs
 * a non-empty title or body or Chime refuses it. Chime also refuses a
 * presentation while the permission is read as denied. A message the provider
 * shows ignores `content`. `suppress` and `delegate` take no `content`, and a
 * decision that carries one does not compile.
 *
 * @example
 * ```ts
 * const decision: ForegroundDecision = {
 *   action: "present",
 *   content: { title: "New message" },
 * };
 * ```
 */
export type ForegroundDecision =
  | { action: "present"; content?: NotificationContent }
  | { action: "suppress"; content?: never }
  | { action: "delegate"; content?: never };
