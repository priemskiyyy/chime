import { INTERACTION_AGE } from "src/utils/constants/limits";
import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkExpiry = (trace: Trace): Violation[] =>
  trace.handlerCalls.flatMap((call) => {
    const delivery = trace.deliveries.find(
      ({ index }) => index === call.delivery,
    );

    if (
      delivery === undefined ||
      call.clock < delivery.clock + INTERACTION_AGE
    ) {
      return [];
    }

    return [
      violate(
        "interaction.expired",
        call.delivery,
        `the press of step ${call.delivery} was handled more than a day after it came`,
      ),
    ];
  });
