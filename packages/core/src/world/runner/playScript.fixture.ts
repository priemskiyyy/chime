import { createScriptRun } from "src/world/runner/createScriptRun.fixture";
import { finishScript } from "src/world/runner/finale/finishScript.fixture";
import { listenToChime } from "src/world/runner/listenToChime.fixture";
import { observeRuntime } from "src/world/runner/observeRuntime.fixture";
import { settleMicrotasks } from "src/world/runner/settleMicrotasks.fixture";
import { waitForMacrotask } from "src/world/runner/waitForMacrotask.fixture";
import { applyStep } from "src/world/steps/applyStep.fixture";
import type { Reaction } from "src/world/types/Reaction";
import type { ScriptEntry } from "src/world/types/ScriptEntry";
import type { TimerMode } from "src/world/types/TimerMode";
import type { TimerWatch } from "src/world/types/TimerWatch";
import type { Trace } from "src/world/types/Trace";

export const playScript = async (
  script: ScriptEntry[],
  mode: TimerMode,
  timers: TimerWatch,
  unhandled: string[],
  reaction: Reaction | null,
): Promise<Trace> => {
  const run = createScriptRun({
    mode,
    unhandled,
    // Its own number, behind all steps and the closing commands.
    reaction:
      reaction === null ? null : { ...reaction, index: script.length + 20 },
  });

  const { world, trace } = run;

  listenToChime(run);

  for (const [index, entry] of script.entries()) {
    if (entry.step.kind === "clock") {
      await settleMicrotasks();
    }

    applyStep(run, entry.step, index);

    if (entry.then === "settle" || entry.step.kind === "clock") {
      await settleMicrotasks();
      observeRuntime(run, index);
    }
  }

  await settleMicrotasks();
  observeRuntime(run, script.length);
  trace.callbacks = run.reactions.callbacks;
  await finishScript(run, script.length);
  await settleMicrotasks();
  await waitForMacrotask();
  trace.leaks.timers = timers.left();
  trace.leaks.executionListeners = world.listeners();

  return trace;
};
