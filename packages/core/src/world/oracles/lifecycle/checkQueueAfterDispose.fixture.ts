import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkQueueAfterDispose = (trace: Trace): Violation[] =>
  trace.observations.flatMap(({ tick, step, interactions }) => {
    if (
      tick < (trace.disposal?.tick ?? Infinity) ||
      interactions.length === 0
    ) {
      return [];
    }

    return [
      violate(
        "queue.after-dispose",
        step,
        `the queue still shows ${interactions.length} presses after dispose`,
      ),
    ];
  });
