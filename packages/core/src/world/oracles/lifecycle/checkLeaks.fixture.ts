import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkLeaks = (trace: Trace): Violation[] => {
  const violations = trace.leaks.unhandled.map((reason) =>
    violate("unhandled-rejection", null, `unhandled rejection: ${reason}`),
  );

  if (trace.leaks.timers !== null && trace.leaks.timers !== 0) {
    violations.push(
      violate(
        "timer.leak",
        null,
        `${trace.leaks.timers} timers were left after dispose`,
      ),
    );
  }

  if (trace.leaks.executionListeners !== 0) {
    violations.push(
      violate(
        "listener.leak",
        null,
        `${trace.leaks.executionListeners} execution listeners were left after dispose`,
      ),
    );
  }

  return violations;
};
