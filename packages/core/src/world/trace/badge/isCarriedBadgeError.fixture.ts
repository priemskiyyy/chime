import { getBadgeReadOwners } from "src/world/trace/badge/getBadgeReadOwners.fixture";
import type { Command } from "src/world/types/Command";
import type { Trace } from "src/world/types/Trace";

export const isCarriedBadgeError = (trace: Trace, command: Command) => {
  const { resolved } = command;

  if (command.op !== "badge.refresh" || resolved === null) {
    return false;
  }

  const own = [...getBadgeReadOwners(trace)].find(
    ([, owner]) => owner === command,
  )?.[0];

  if (own?.outcome !== "ok" || (own.delivered ?? Infinity) > resolved.tick) {
    return false;
  }

  return trace.commands.some(
    (other) =>
      other !== command &&
      other.op.startsWith("badge.") &&
      other.resolved !== null &&
      // A write that was cancelled marks the snapshot before its caller hears of it.
      Math.min(other.resolved.tick, other.aborted?.tick ?? Infinity) <
        resolved.tick &&
      (other.resolved.outcome.code === resolved.outcome.code ||
        (resolved.outcome.code === "OUTCOME_UNKNOWN" &&
          other.resolved.outcome.status === "unknown")),
  );
};
