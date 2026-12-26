import type { Command } from "src/world/types/Command";
import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";

export const getBadgeReadOwners = (trace: Trace): Map<SdkCall, Command> => {
  const owners = new Map<SdkCall, Command>();

  for (const call of trace.calls) {
    const owner = trace.commands.find(
      ({ op, index }) => op === "badge.refresh" && index === call.command,
    );

    if (call.op === "badge.read" && owner !== undefined) {
      owners.set(call, owner);
    }
  }

  return owners;
};
