import type { Authorization } from "src/world/types/Authorization";
import type { CallMode } from "src/world/types/CallMode";
import type { SdkOp } from "src/world/types/SdkOp";

// Ticks: Chime called the port (invoked), the world read its truth (sampled), the answer reached Chime (delivered).
export type SdkCall = {
  op: SdkOp;
  invoked: number;
  sampled: number | null;
  delivered: number | null;
  outcome: "pending" | "ok" | "rejected";
  mode: CallMode;
  disposed: boolean;
  clock: number;
  authorization: Authorization | null;
  token: string | null;
  badge: number | null;
  command: number | null;
  ref: string | null;
  trigger: number | null;
};
