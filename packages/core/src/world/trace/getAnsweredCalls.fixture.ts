import type { SdkCall } from "src/world/types/SdkCall";
import type { SdkOp } from "src/world/types/SdkOp";
import type { Trace } from "src/world/types/Trace";

// Sorted by when the world sampled its truth, which is not the order the answers were delivered in.
export const getAnsweredCalls = (
  trace: Trace,
  ops: SdkOp[],
  until: number,
): SdkCall[] =>
  trace.calls
    .filter(
      (call) =>
        ops.includes(call.op) &&
        call.delivered !== null &&
        call.delivered <= until &&
        call.sampled !== null,
    )
    .sort((left, right) => (left.sampled ?? 0) - (right.sampled ?? 0));
