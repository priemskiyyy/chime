import type { ScriptEntry } from "src/world/types/ScriptEntry";
import type { WorldStep } from "src/world/types/WorldStep";

export const settle = (step: WorldStep): ScriptEntry => ({
  step,
  then: "settle",
});
