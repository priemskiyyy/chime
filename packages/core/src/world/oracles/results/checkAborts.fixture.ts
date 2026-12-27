import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkAborts = (trace: Trace): Violation[] =>
  trace.commands.flatMap(({ index, op, aborted }) => {
    const isCalled = trace.calls.some(
      ({ command, invoked }) =>
        aborted !== null && command === index && invoked > aborted.tick,
    );

    if (!isCalled) {
      return [];
    }

    return [
      violate(
        "command.after-abort",
        index,
        `step ${index} ${op} reached the SDK after its caller had cancelled it`,
      ),
    ];
  });
