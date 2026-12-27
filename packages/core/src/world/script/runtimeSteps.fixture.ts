import type fc from "fast-check";
import { constantStep } from "src/world/script/constantStep.fixture";
import type { WorldStep } from "src/world/types/WorldStep";

export const RUNTIME_STEPS: fc.WeightedArbitrary<WorldStep>[] = [
  { weight: 3, arbitrary: constantStep({ kind: "start" }) },
  { weight: 1, arbitrary: constantStep({ kind: "dispose" }) },
  { weight: 1, arbitrary: constantStep({ kind: "second" }) },
  { weight: 3, arbitrary: constantStep({ kind: "permissions.request" }) },
  { weight: 6, arbitrary: constantStep({ kind: "permissions.refresh" }) },
  { weight: 1, arbitrary: constantStep({ kind: "permissions.get" }) },
  { weight: 3, arbitrary: constantStep({ kind: "push.register" }) },
  { weight: 4, arbitrary: constantStep({ kind: "push.refresh" }) },
];
