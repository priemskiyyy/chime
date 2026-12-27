import { getNativeObservation } from "src/world/runner/messages/getNativeObservation.fixture";
import { recordDelivery } from "src/world/runner/recordDelivery.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

// The SDK calls a listener of a start that has failed or of a Chime that has ended, which it was told to forget.
export const pressLate = (run: ScriptRun, index: number) => {
  const { world } = run;
  const { sinks } = world.mock.raw;
  const [first] = sinks;

  if (first === undefined || (sinks.length === 1 && world.acquired())) {
    return;
  }

  recordDelivery(run, index, "late-press");
  first.interaction({
    ...getNativeObservation(index, `late-${index}`),
    presentation: "provider-controlled",
    kind: "press",
    action: null,
    input: undefined,
  });
};
