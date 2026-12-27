import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkFences = (trace: Trace): Violation[] =>
  trace.handlerCalls.flatMap((call) => {
    const ended = call.ended?.tick ?? Infinity;

    const isFenced = trace.fences.some(
      ({ tick }) => call.tick < tick && tick < ended,
    );

    if (!isFenced || call.aborted !== null) {
      return [];
    }

    return [
      violate(
        "handler.not-fenced",
        call.delivery,
        `handler call for step ${call.delivery} went on after its consumer had left, turned not ready or changed its scope`,
      ),
    ];
  });
