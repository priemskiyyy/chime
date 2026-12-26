import { countCallsInFlight } from "src/world/trace/countCallsInFlight.fixture";
import type { SdkOp } from "src/world/types/SdkOp";
import type { Trace } from "src/world/types/Trace";

// A call still in flight at dispose may have parked an answer that the closed store never commits.
export const isFrozenAfterDispose = (
  trace: Trace,
  tick: number,
  ops: SdkOp[],
) => {
  const disposal = trace.disposal?.tick ?? Number.POSITIVE_INFINITY;

  return tick > disposal && countCallsInFlight(trace, ops, disposal) > 0;
};
