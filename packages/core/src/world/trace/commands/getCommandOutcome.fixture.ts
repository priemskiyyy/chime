import type { CommandOp } from "src/world/types/CommandOp";
import type { Outcome } from "src/world/types/Outcome";
import type { Trace } from "src/world/types/Trace";

export const getCommandOutcome = (
  trace: Trace,
  step: number,
  op: CommandOp,
): Outcome | null =>
  trace.commands.find((command) => command.index === step && command.op === op)
    ?.resolved?.outcome ?? null;
