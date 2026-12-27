import { DEFAULT_INTERACTION_TIMEOUT } from "src/utils/constants/defaults";
import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

// `failed` says that the handler threw. One that is stopped because its time is over may have had an effect.
export const checkTimedOut = (trace: Trace): Violation[] =>
  trace.handlerCalls.flatMap((call) => {
    const { aborted, hasThrown } = call;

    if (aborted === null || hasThrown) {
      return [];
    }

    const isLate = trace.changes.some(
      ({ what, tick, value }) =>
        what === "clock" &&
        tick > call.tick &&
        tick <= aborted.tick &&
        Number(value) - call.clock >= DEFAULT_INTERACTION_TIMEOUT,
    );

    const seen = trace.observations
      .find(({ tick }) => tick > aborted.tick)
      ?.interactions.find(({ id }) => id === call.interaction.id);

    if (!isLate || seen?.state !== "failed") {
      return [];
    }

    return [
      violate(
        "handler.timed-out-as-failed",
        call.delivery,
        `the press of step ${call.delivery} ran out of time and reads failed, as if it had no effect`,
      ),
    ];
  });
