import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkOneAtATime = (trace: Trace): Violation[] =>
  trace.handlerCalls.flatMap((call) => {
    const beside = trace.handlerCalls.find(
      ({ tick, aborted, ended }) =>
        tick < call.tick &&
        (aborted?.tick ?? Infinity) > call.tick &&
        (ended?.tick ?? Infinity) > call.tick,
    );

    if (beside === undefined) {
      return [];
    }

    return [
      violate(
        "handler.two-at-once",
        call.delivery,
        `handler call for step ${call.delivery} began while the one for step ${beside.delivery} was still running`,
      ),
    ];
  });
