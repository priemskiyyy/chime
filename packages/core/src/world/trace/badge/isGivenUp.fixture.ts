import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";

/** Whether the caller of a badge write had stopped waiting by then, because its time was over or because it had cancelled and heard so. A write times out from the moment its command was made, so time spent queued counts. */
export const isGivenUp = (
  trace: Trace,
  call: SdkCall,
  then: { tick: number; clock: number },
) => {
  const command = trace.commands.find(
    ({ op, index }) => op === "badge.set" && index === call.command,
  );

  const since = command?.clock ?? call.clock;

  return (
    // Real timers do not follow the clock of the world.
    (trace.timers === "fake" &&
      then.clock - since >= DEFAULT_OPERATION_TIMEOUT) ||
    (command !== undefined &&
      command.aborted !== null &&
      (command.resolved?.tick ?? Infinity) < then.tick)
  );
};
