import type { Trace } from "src/world/types/Trace";

export const clampToDisposal = (trace: Trace, tick: number) =>
  Math.min(tick, trace.disposal?.tick ?? Number.POSITIVE_INFINITY);
