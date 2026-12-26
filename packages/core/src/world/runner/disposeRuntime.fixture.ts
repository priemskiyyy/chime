import type { ScriptRun } from "src/world/types/ScriptRun";

export const disposeRuntime = ({ world, trace }: ScriptRun) => {
  world.markDisposed();
  trace.disposal = trace.disposal ?? { tick: world.next() };
  world.chime.dispose();
};
