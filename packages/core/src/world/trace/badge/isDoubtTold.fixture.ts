import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";

/** Whether the badge had told the application by then that nobody knows what became of this write. It does so before the command answers. */
export const isDoubtTold = (trace: Trace, write: SdkCall, until: number) =>
  trace.doubts.some(({ tick }) => write.invoked < tick && tick < until);
