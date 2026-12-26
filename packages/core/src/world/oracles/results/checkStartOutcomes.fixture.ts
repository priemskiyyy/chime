import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import { violate } from "src/world/oracles/violate.fixture";
import type { Command } from "src/world/types/Command";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const getFlightClock = (trace: Trace, command: Command) =>
  Math.min(
    ...trace.commands.flatMap((other) => {
      if (
        other.op !== "start" ||
        other.issued > command.issued ||
        (other.resolved !== null && other.resolved.tick < command.issued)
      ) {
        return [];
      }

      return [other.clock];
    }),
  );

export const checkStartOutcomes = (trace: Trace): Violation[] => {
  const violations: Violation[] = [];
  const disposal = trace.disposal?.tick ?? Number.POSITIVE_INFINITY;

  for (const command of trace.commands) {
    const { resolved } = command;

    if (command.op !== "start" || resolved === null) {
      continue;
    }

    const code = resolved.outcome.code;
    const since = getFlightClock(trace, command);

    const acquired = trace.calls
      .filter((call) => call.op === "ready" && call.invoked <= resolved.tick)
      .at(-1);

    if (resolved.outcome.status === "failed") {
      const explained =
        (code === "DISPOSED" && disposal <= resolved.tick) ||
        (code === "NATIVE_REJECTION" && acquired?.outcome === "rejected") ||
        (code === "TIMEOUT" &&
          acquired?.mode === "hold" &&
          trace.timers === "fake" &&
          resolved.clock - since >= DEFAULT_OPERATION_TIMEOUT);

      if (!explained) {
        violations.push(
          violate(
            "start.unexplained",
            command.index,
            `step ${command.index} start failed with ${code}, which the world did not cause`,
          ),
        );
      }
    }

    if (
      resolved.outcome.status === "active" &&
      (acquired?.outcome !== "ok" ||
        (acquired.delivered ?? Number.POSITIVE_INFINITY) > resolved.tick)
    ) {
      violations.push(
        violate(
          "start.active-without-ready",
          command.index,
          `step ${command.index} start reported active but the SDK had not answered ready`,
        ),
      );
    }
  }

  return violations;
};
