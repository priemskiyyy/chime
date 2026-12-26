import type { Operation } from "src/types/Operation";

/**
 * Which half of a combined adapter owns each operation: registration goes to
 * the transport, presentation to the presenter, and permission to the
 * presenter when it can read it and to the transport otherwise.
 */
export const COMBINE_OWNERS = {
  "permission.read": "permission",
  "permission.request": "permission",
  "settings.open": "permission",
  "push.register": "registration",
  "push.refresh": "registration",
  display: "presentation",
  schedule: "presentation",
  "displayed.list": "presentation",
  "displayed.dismiss": "presentation",
  "scheduled.list": "presentation",
  "scheduled.cancel": "presentation",
  "badge.read": "presentation",
  "badge.set": "presentation",
} satisfies Record<
  Exclude<Operation, "background">,
  "permission" | "registration" | "presentation"
>;
