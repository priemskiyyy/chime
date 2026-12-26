import type { WorldStep } from "src/world/types/WorldStep";

export type ScriptEntry = { step: WorldStep; then: "settle" | "continue" };
