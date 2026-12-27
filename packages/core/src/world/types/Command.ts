import type { CommandOp } from "src/world/types/CommandOp";
import type { Outcome } from "src/world/types/Outcome";
import type { Phase } from "src/world/types/Phase";
import type { Truth } from "src/world/types/Truth";

export type Command = {
  index: number;
  op: CommandOp;
  issued: number;
  clock: number;
  truth: Truth;
  phase: Phase;
  trigger: number | null;
  ref: string | null;
  aborted: { tick: number } | null;
  resolved: { tick: number; clock: number; outcome: Outcome } | null;
};
