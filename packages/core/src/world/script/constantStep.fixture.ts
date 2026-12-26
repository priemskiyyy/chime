import fc from "fast-check";

import type { WorldStep } from "src/world/types/WorldStep";

export const constantStep = (step: WorldStep): fc.Arbitrary<WorldStep> =>
  fc.constant(step);
