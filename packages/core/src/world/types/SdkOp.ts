export type SdkOp =
  | "ready"
  | "initial"
  | "permission.read"
  | "permission.request"
  | "push.register"
  | "push.refresh"
  | "display"
  | "schedule"
  | "dismiss"
  | "cancel"
  | "badge.read"
  | "badge.set";
