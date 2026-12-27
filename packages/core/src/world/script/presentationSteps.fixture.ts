import fc from "fast-check";
import { BADGE_COUNT } from "src/world/script/badgeCount.fixture";
import { constantStep } from "src/world/script/constantStep.fixture";
import type { WorldStep } from "src/world/types/WorldStep";

export const PRESENTATION_STEPS: fc.WeightedArbitrary<WorldStep>[] = [
  { weight: 9, arbitrary: constantStep({ kind: "display" }) },
  {
    weight: 4,
    arbitrary: fc
      .constantFrom(500, 5_000, 60_000)
      .map((delay): WorldStep => ({ kind: "schedule", delay })),
  },
  {
    weight: 2,
    arbitrary: fc
      .nat(3)
      .map((target): WorldStep => ({ kind: "dismiss", target })),
  },
  {
    weight: 2,
    arbitrary: fc
      .nat(3)
      .map((target): WorldStep => ({ kind: "cancel", target })),
  },
  {
    weight: 3,
    arbitrary: BADGE_COUNT.map((value): WorldStep => ({
      kind: "badge.set",
      value,
    })),
  },
  { weight: 4, arbitrary: constantStep({ kind: "badge.refresh" }) },
  { weight: 2, arbitrary: constantStep({ kind: "abort" }) },
];
