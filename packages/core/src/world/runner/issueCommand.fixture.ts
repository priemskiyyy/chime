import { getPhase } from "src/world/runner/getPhase.fixture";
import type { Command } from "src/world/types/Command";
import type { CommandOp } from "src/world/types/CommandOp";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const issueCommand = (
  run: ScriptRun,
  index: number,
  op: CommandOp,
  extra: { trigger?: number; ref?: string } = {},
): Command => {
  const { world, trace } = run;

  const command: Command = {
    index,
    op,
    issued: world.next(),
    clock: world.truth.clock,
    truth: world.snapshot(),
    phase: getPhase(run),
    trigger: extra.trigger ?? null,
    ref: extra.ref ?? null,
    aborted: null,
    resolved: null,
  };

  trace.commands.push(command);

  return command;
};
