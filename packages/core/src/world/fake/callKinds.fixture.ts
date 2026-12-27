import type { CallKind } from "src/world/types/CallKind";

export const CALL_KINDS: CallKind[] = [
  "ready",
  "initial",
  "permission-read",
  "permission-request",
  "push",
  "badge-read",
  "badge-set",
  "display",
  "schedule",
  "handler",
];
