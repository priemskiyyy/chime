import fc from "fast-check";
import { constantStep } from "src/world/script/constantStep.fixture";
import type { WorldStep } from "src/world/types/WorldStep";

const scope = fc.constantFrom(null, "a", "b");

export const CONSUMER_STEPS: fc.WeightedArbitrary<WorldStep>[] = [
  {
    weight: 3,
    arbitrary: fc
      .tuple(fc.boolean(), scope)
      .map(([ready, value]): WorldStep => ({
        kind: "consume",
        ready,
        scope: value,
      })),
  },
  {
    weight: 3,
    arbitrary: fc
      .tuple(fc.boolean(), scope)
      .map(([ready, value]): WorldStep => ({
        kind: "consumer",
        ready,
        scope: value,
      })),
  },
  { weight: 1, arbitrary: constantStep({ kind: "consumer.dispose" }) },
  { weight: 1, arbitrary: constantStep({ kind: "retry" }) },
  { weight: 1, arbitrary: constantStep({ kind: "discard" }) },
  { weight: 1, arbitrary: constantStep({ kind: "sign-out" }) },
];
