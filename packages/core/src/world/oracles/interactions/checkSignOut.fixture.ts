import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

// Chime knows no people. This holds only because the application drops the queue when somebody leaves, and only for what the queue shows by then.
export const checkSignOut = (trace: Trace): Violation[] =>
  trace.handlerCalls.flatMap((call) => {
    const isCrossed = trace.signOuts.some(
      ({ tick, dropped }) =>
        tick < call.tick && dropped.includes(call.interaction.id),
    );

    if (!isCrossed) {
      return [];
    }

    return [
      violate(
        "people.crossed",
        call.delivery,
        `the press of step ${call.delivery} was dropped at a sign-out, and handled after it`,
      ),
    ];
  });
