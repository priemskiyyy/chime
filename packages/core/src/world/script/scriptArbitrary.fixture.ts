import fc from "fast-check";

import { CONSUMER_STEPS } from "src/world/script/consumerSteps.fixture";
import { DELIVERY_STEPS } from "src/world/script/deliverySteps.fixture";
import { PRESENTATION_STEPS } from "src/world/script/presentationSteps.fixture";
import { RUNTIME_STEPS } from "src/world/script/runtimeSteps.fixture";
import { SCENARIO_PREFIXES } from "src/world/script/scenarioPrefixes.fixture";
import { WORLD_CHANGE_STEPS } from "src/world/script/worldChangeSteps.fixture";
import type { ScriptEntry } from "src/world/types/ScriptEntry";

const step = fc.oneof(
  ...WORLD_CHANGE_STEPS,
  ...RUNTIME_STEPS,
  ...PRESENTATION_STEPS,
  ...CONSUMER_STEPS,
  ...DELIVERY_STEPS,
);

const entry: fc.Arbitrary<ScriptEntry> = fc
  .tuple(step, fc.constantFrom("settle", "settle", "settle", "continue"))
  .map(([value, then]): ScriptEntry => ({ step: value, then }));

export const scriptArbitrary: fc.Arbitrary<ScriptEntry[]> = fc
  .tuple(
    fc.constantFrom(...SCENARIO_PREFIXES),
    fc.array(entry, { minLength: 8, maxLength: 45, size: "max" }),
  )
  .map(([prefix, rest]) => [...prefix, ...rest]);
