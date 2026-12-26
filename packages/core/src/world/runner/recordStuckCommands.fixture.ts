import type { ScriptRun } from "src/world/types/ScriptRun";

const STUCK_AFTER = 25_000;

export const recordStuckCommands = (
  { world, trace }: ScriptRun,
  step: number,
) => {
  for (const command of trace.commands) {
    if (
      command.resolved === null &&
      command.op !== "permissions.request" &&
      command.op !== "present" &&
      world.truth.clock - command.clock >= STUCK_AFTER
    ) {
      trace.stuck.push({ step, command: command.index, op: command.op });
    }
  }
};
