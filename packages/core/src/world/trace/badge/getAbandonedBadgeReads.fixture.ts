import { getBadgeReadOwners } from "src/world/trace/badge/getBadgeReadOwners.fixture";
import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";

export const getAbandonedBadgeReads = (trace: Trace): SdkCall[] =>
  [...getBadgeReadOwners(trace)].flatMap(([call, command]) => {
    if (
      command.resolved === null ||
      command.resolved.outcome.status === "ready" ||
      call.invoked >= command.resolved.tick ||
      (call.delivered ?? 0) <= command.resolved.tick
    ) {
      return [];
    }

    return [call];
  });
