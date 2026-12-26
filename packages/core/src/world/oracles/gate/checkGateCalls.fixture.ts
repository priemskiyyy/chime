import { violate } from "src/world/oracles/violate.fixture";
import { getGateSdkCalls } from "src/world/trace/commands/getGateSdkCalls.fixture";
import { isGatedCommand } from "src/world/trace/commands/isGatedCommand.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkGateCalls = (trace: Trace): Violation[] =>
  trace.commands.flatMap((command) => {
    if (!isGatedCommand(command)) {
      return [];
    }

    const sdk = getGateSdkCalls(trace, command);
    const label = `step ${command.index} ${command.op}`;
    const refused = command.resolved?.outcome.code === "PERMISSION_REQUIRED";
    const violations: Violation[] = [];

    if (sdk.length > 1) {
      violations.push(
        violate(
          "sdk.twice",
          command.index,
          `${label}: the SDK was called ${sdk.length} times`,
        ),
      );
    }

    if (refused && sdk.length > 0) {
      violations.push(
        violate(
          "gate.refused-but-called",
          command.index,
          `${label}: refused with PERMISSION_REQUIRED and still reached the SDK`,
        ),
      );
    }

    return violations;
  });
