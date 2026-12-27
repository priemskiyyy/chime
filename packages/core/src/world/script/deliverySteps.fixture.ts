import fc from "fast-check";
import { constantStep } from "src/world/script/constantStep.fixture";
import type { WorldStep } from "src/world/types/WorldStep";

export const DELIVERY_STEPS: fc.WeightedArbitrary<WorldStep>[] = [
  { weight: 5, arbitrary: constantStep({ kind: "press" }) },
  { weight: 2, arbitrary: constantStep({ kind: "launch" }) },
  { weight: 1, arbitrary: constantStep({ kind: "late-press" }) },
  { weight: 3, arbitrary: constantStep({ kind: "act" }) },
  { weight: 2, arbitrary: constantStep({ kind: "duplicate" }) },
  { weight: 4, arbitrary: constantStep({ kind: "receive" }) },
  {
    weight: 1,
    arbitrary: fc
      .boolean()
      .map((present): WorldStep => ({ kind: "register-background", present })),
  },
  { weight: 3, arbitrary: constantStep({ kind: "background" }) },
  { weight: 2, arbitrary: constantStep({ kind: "fire" }) },
];
