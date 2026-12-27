import { createWorld } from "src/world/fake/createWorld.fixture";
import { createInteractionHandler } from "src/world/runner/createInteractionHandler.fixture";
import { createTrace } from "src/world/runner/createTrace.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { TimerMode } from "src/world/types/TimerMode";

export const createScriptRun = ({
  mode,
  unhandled,
}: {
  mode: TimerMode;
  unhandled: string[];
}): ScriptRun => {
  const world = createWorld({ timers: mode });
  const trace = createTrace({ world, mode, unhandled });

  const consumer: ScriptRun["consumer"] = {
    registration: null,
    live: false,
    ready: false,
  };

  return {
    world,
    trace,
    consumer,
    handler: createInteractionHandler({ world, trace, consumer }),
    interactions: new Map<string, number>(),
    displays: [],
    schedules: [],
    fired: new Set(),
    background: { registered: false, present: false },
  };
};
