import { applyStep } from "src/world/steps/applyStep.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { WorldStep } from "src/world/types/WorldStep";

const react = (
  run: ScriptRun,
  { act, index }: { act: WorldStep; index: number },
) => {
  const from = run.world.next();

  applyStep(run, act, index);
  run.trace.reactions.push({ from, to: run.world.next() });
};

// Every callback of the application ends here, and the one that the script means does something itself.
export const reactInside = (run: ScriptRun) => {
  const { reactions } = run;
  const at = reactions.callbacks;

  reactions.callbacks += 1;

  if (reactions.numbered?.at === at) {
    react(run, reactions.numbered);
  }

  const { planned } = reactions;

  if (planned !== null) {
    reactions.planned = null;
    react(run, planned);
  }
};
