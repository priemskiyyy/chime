import type { ScriptEntry } from "src/world/types/ScriptEntry";
import type { WorldStep } from "src/world/types/WorldStep";

export const overlap = (step: WorldStep): ScriptEntry => ({
  step,
  then: "continue",
});
