import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";

// A write times out from the moment its command was made, so time spent queued counts.
export const getBadgeWriteClock = (trace: Trace, call: SdkCall) =>
  trace.commands.find(
    ({ op, index }) => op === "badge.set" && index === call.command,
  )?.clock ?? call.clock;
