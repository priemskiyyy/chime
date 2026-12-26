/**
 * Names an operation an adapter can implement. `chime.operations` lists the
 * ones the adapter declares.
 *
 * @example
 * ```ts
 * const operation: Operation = "schedule";
 * ```
 */
export type Operation =
  | "permission.read"
  | "permission.request"
  | "settings.open"
  | "push.register"
  | "push.refresh"
  | "display"
  | "schedule"
  | "displayed.list"
  | "displayed.dismiss"
  | "scheduled.list"
  | "scheduled.cancel"
  | "badge.read"
  | "badge.set"
  | "background";
