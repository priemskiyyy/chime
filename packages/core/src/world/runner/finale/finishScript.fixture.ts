import { CALL_KINDS } from "src/world/fake/callKinds.fixture";
import { runFinale } from "src/world/runner/finale/runFinale.fixture";
import { settleMicrotasks } from "src/world/runner/settleMicrotasks.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const finishScript = async (run: ScriptRun, length: number) => {
  const { world } = run;

  for (const kind of CALL_KINDS) {
    world.setMode(kind, "ok");
  }

  world.setExecution({ phase: "foreground", interaction: "available" });
  world.releaseAll();
  await settleMicrotasks();

  if (!world.disposed) {
    await runFinale(run, length);
  }

  world.releaseAll();
};
