import { getBadgeReadOwners } from "src/world/trace/badge/getBadgeReadOwners.fixture";
import { isDoubtTold } from "src/world/trace/badge/isDoubtTold.fixture";
import type { LateWrites } from "src/world/types/LateWrites";
import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";

export const getLateBadgeWrites = (trace: Trace): LateWrites => {
  const owners = getBadgeReadOwners(trace);
  const late: LateWrites = { settled: [], racing: [] };

  const consumed = (read: SdkCall) => {
    const owner = owners.get(read);

    return (
      owner?.resolved !== null &&
      owner?.resolved !== undefined &&
      (read.delivered ?? Infinity) <= owner.resolved.tick
    );
  };

  const isNewest = (read: SdkCall) =>
    !trace.calls.some(
      (other) =>
        other.op === "badge.read" &&
        other.invoked > read.invoked &&
        other.invoked < (read.delivered ?? Infinity) &&
        (other.delivered ?? Infinity) > (read.delivered ?? Infinity),
    );

  const isApart = (left: SdkCall, right: SdkCall) =>
    trace.observations.some(
      ({ tick }) =>
        tick > (left.delivered ?? Infinity) &&
        tick < (right.delivered ?? Infinity),
    );

  for (const command of trace.commands) {
    const { resolved } = command;

    if (
      command.op !== "badge.set" ||
      resolved === null ||
      resolved.outcome.status === "ready"
    ) {
      continue;
    }

    for (const call of trace.calls) {
      if (
        call.op !== "badge.set" ||
        call.command !== command.index ||
        (call.sampled ?? 0) <= resolved.tick
      ) {
        continue;
      }

      const reads = trace.calls.filter(
        (read) =>
          read.op === "badge.read" &&
          read.outcome === "ok" &&
          consumed(read) &&
          (read.invoked > resolved.tick ||
            isDoubtTold(trace, call, read.invoked)) &&
          (read.sampled ?? 0) < (call.sampled ?? 0),
      );

      if (reads.some((read) => isNewest(read) && isApart(read, call))) {
        late.settled.push(call);
      } else if (reads.length > 0) {
        late.racing.push(call);
      }
    }
  }

  return late;
};
