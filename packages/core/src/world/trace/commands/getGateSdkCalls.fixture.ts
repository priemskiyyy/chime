import type { Command } from "src/world/types/Command";
import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";

export const getGateSdkCalls = (trace: Trace, command: Command): SdkCall[] =>
  trace.calls.filter(
    (call) =>
      (call.op === "display" || call.op === "schedule") &&
      call.command === command.index &&
      call.invoked > command.issued,
  );
