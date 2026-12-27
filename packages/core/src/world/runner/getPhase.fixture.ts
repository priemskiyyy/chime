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
    const { state } = world.chime.status.get();

    // Who hears of the end of a start in a callback hears it before the promise of that start does.
    if (state === "active" || state === "failed") {
      return state;
    }

    return "starting";
  }

  if (last.resolved.outcome.status === "active") {
    return "active";
  }

  return "failed";
};
