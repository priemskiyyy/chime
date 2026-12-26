import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkHandlerRuns = (trace: Trace): Violation[] =>
  trace.handlerCalls.flatMap((call) => {
    const label = `handler call for step ${call.delivery}`;
    const { runtime, visibility } = call.execution;
    const violations: Violation[] = [];

    if (call.disposed) {
      violations.push(
        violate(
          "interaction.after-dispose",
          call.delivery,
          `${label} ran after dispose`,
        ),
      );
    }

    if (!call.registered || !call.ready) {
      violations.push(
        violate(
          "interaction.not-ready",
          call.delivery,
          `${label} ran while the consumer was ${call.registered ? "not ready" : "not registered"}`,
        ),
      );
    }

    if (
      runtime === "headless" ||
      visibility === "inactive" ||
      visibility === "background"
    ) {
      violations.push(
        violate(
          "interaction.unable",
          call.delivery,
          `${label} ran while the world said ${runtime}/${visibility}`,
        ),
      );
    }

    return violations;
  });
