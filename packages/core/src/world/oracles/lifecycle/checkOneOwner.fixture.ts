import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkOneOwner = (trace: Trace): Violation[] =>
  trace.seconds.flatMap(({ tick, code }) => {
    if (code === "OWNERSHIP_CONFLICT") {
      return [];
    }

    return [
      violate(
        "owner.second",
        null,
        `a second Chime over the same SDK answered ${code} (tick ${tick}), expected OWNERSHIP_CONFLICT`,
      ),
    ];
  });
