import type { Trace } from "src/world/types/Trace";

export const getObservationTick = (trace: Trace, step: number) =>
  trace.observations.find((observation) => observation.step === step)?.tick ??
  Infinity;
