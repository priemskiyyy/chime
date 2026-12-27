import type { WorldStep } from "src/world/types/WorldStep";

/** What the callback with this number does, counted over all callbacks of a script. */
export type Reaction = { at: number; act: WorldStep };
