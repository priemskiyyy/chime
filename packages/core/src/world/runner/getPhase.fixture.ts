import type { Phase } from "src/world/types/Phase";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const getPhase = ({ world, trace }: ScriptRun): Phase => {
  if (world.disposed) {
    return "disposed";
  }

  const last = trace.commands.filter(({ op }) => op === "start").at(-1);

  if (last === undefined) {
    return "unstarted";
  }

  if (last.resolved === null) {
    return "starting";
  }

  if (last.resolved.outcome.status === "active") {
    return "active";
  }

  return "failed";
};
