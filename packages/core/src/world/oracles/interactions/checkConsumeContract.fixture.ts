import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkConsumeContract = (trace: Trace): Violation[] =>
  trace.consumes.flatMap((consume) => {
    let expected: string | null = null;

    if (consume.disposed) {
      expected = "DISPOSED";
    } else if (consume.live) {
      expected = "INTERACTION_CONSUMER_CONFLICT";
    }

    if (consume.code === expected) {
      return [];
    }

    return [
      violate(
        "consume.contract",
        null,
        `consume threw ${consume.code}, expected ${expected}`,
      ),
    ];
  });
