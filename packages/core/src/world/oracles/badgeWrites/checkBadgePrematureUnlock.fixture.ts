import { violate } from "src/world/oracles/violate.fixture";
import { isGivenUp } from "src/world/trace/badge/isGivenUp.fixture";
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
        isGivenUp(trace, other, { tick: call.invoked, clock: call.clock }),
    );

    if (stuck === undefined) {
      return [];
    }

    // A read settles a stuck write only when it was made after the write's timeout.
    const unlocked = trace.calls.some(
      (read) =>
        read.op === "badge.read" &&
        read.outcome === "ok" &&
        isGivenUp(trace, stuck, { tick: read.invoked, clock: read.clock }) &&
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
