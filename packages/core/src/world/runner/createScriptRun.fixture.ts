import { createWorld } from "src/world/fake/createWorld.fixture";
import { createInteractionHandler } from "src/world/runner/createInteractionHandler.fixture";
import { createTrace } from "src/world/runner/createTrace.fixture";
import { reactInside } from "src/world/runner/reactInside.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { TimerMode } from "src/world/types/TimerMode";

export const createScriptRun = ({
  mode,
  unhandled,
  reaction,
}: {
  mode: TimerMode;
  unhandled: string[];
  reaction: ScriptRun["reactions"]["numbered"];
}): ScriptRun => {
  const world = createWorld({ timers: mode });
  const trace = createTrace({ world, mode, unhandled });

  const consumer: ScriptRun["consumer"] = {
    registration: null,
    live: false,
    ready: false,
    scope: null,
  };

  const run: ScriptRun = {
    world,
    trace,
    consumer,
    handler: createInteractionHandler({
      world,
      trace,
      consumer,
      react: () => reactInside(run),
    }),
    interactions: new Map<string, number>(),
    displays: [],
    schedules: [],
    fired: new Set(),
    dropped: new Set(),
    last: null,
    reactions: { callbacks: 0, numbered: reaction, planned: null },
    background: { registered: false, present: false },
  };

  return run;
};
