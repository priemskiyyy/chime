import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkLatePresses = (trace: Trace): Violation[] =>
  trace.deliveries.flatMap(({ index, how }) => {
    const isHandled = trace.handlerCalls.some(
      ({ delivery }) => delivery === index,
    );

    if (how !== "late-press" || !isHandled) {
      return [];
    }

    return [
      violate(
        "interaction.late",
        index,
        `step ${index} came through a listener that was over, and was handled`,
      ),
    ];
  });
