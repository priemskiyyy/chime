import type { ScriptRun } from "src/world/types/ScriptRun";

const MAX_INTERACTION_DELIVERIES = 24;

export const canDeliverInteraction = ({ world, trace }: ScriptRun) =>
  world.hasSink() &&
  trace.deliveries.filter(({ how }) => how !== "receive").length <
    MAX_INTERACTION_DELIVERIES;
