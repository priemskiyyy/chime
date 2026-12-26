import { getCommandOps } from "src/world/trace/commands/getCommandOps.fixture";
import type { Command } from "src/world/types/Command";
import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";

export const getCommandCalls = (trace: Trace, command: Command): SdkCall[] => {
  const ops = getCommandOps(command);

  return trace.calls.filter((call) => {
    if (
      !ops.includes(call.op) ||
      call.invoked <= command.issued ||
      call.invoked >= (command.resolved?.tick ?? Number.POSITIVE_INFINITY)
    ) {
      return false;
    }

    if (
      command.op === "display" ||
      command.op === "schedule" ||
      command.op === "present" ||
      command.op === "badge.set" ||
      command.op === "badge.refresh"
    ) {
      return call.command === command.index;
    }

    if (command.op === "dismiss" || command.op === "cancel") {
      return call.ref === command.ref;
    }

    return true;
  });
};
