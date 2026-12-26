import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import { violate } from "src/world/oracles/violate.fixture";
import { getBadgeWriteClock } from "src/world/trace/badge/getBadgeWriteClock.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkBadgePrematureUnlock = (trace: Trace): Violation[] =>
  trace.calls.flatMap((call) => {
    if (call.op !== "badge.set" || trace.timers !== "fake") {
      return [];
    }

    const stuck = trace.calls.find(
      (other) =>
        other.op === "badge.set" &&
        other.invoked < call.invoked &&
        (other.delivered ?? Infinity) > call.invoked &&
        call.clock - getBadgeWriteClock(trace, other) >=
          DEFAULT_OPERATION_TIMEOUT,
    );

    if (stuck === undefined) {
      return [];
    }

    // A read settles a stuck write only when it was made after the write's timeout.
    const unlocked = trace.calls.some(
      (read) =>
        read.op === "badge.read" &&
        read.outcome === "ok" &&
        read.clock - getBadgeWriteClock(trace, stuck) >=
          DEFAULT_OPERATION_TIMEOUT &&
        (read.delivered ?? Infinity) < call.invoked,
    );

    if (unlocked) {
      return [];
    }

    return [
      violate(
        "badge.premature-unlock",
        null,
        `a badge write reached the SDK at tick ${call.invoked} while the write from tick ${stuck.invoked} was held past its timeout and no later read had settled it`,
      ),
    ];
  });
