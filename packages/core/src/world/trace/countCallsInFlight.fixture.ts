import type { SdkOp } from "src/world/types/SdkOp";
import type { Trace } from "src/world/types/Trace";

export const countCallsInFlight = (trace: Trace, ops: SdkOp[], tick: number) =>
  trace.calls.filter(
    (call) =>
      ops.includes(call.op) &&
      call.invoked < tick &&
      (call.delivered === null || call.delivered > tick),
  ).length;
