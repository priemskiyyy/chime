import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkLifecycle = (trace: Trace): Violation[] => [
  ...trace.calls.flatMap((call) => {
    if (!call.disposed) {
      return [];
    }

    return [
      violate(
        "sdk.after-dispose",
        null,
        `the SDK was called for ${call.op} after dispose (tick ${call.invoked})`,
      ),
    ];
  }),
  ...trace.commands.flatMap((command) => {
    if (command.resolved !== null || command.op === "present") {
      return [];
    }

    return [
      violate(
        "command.never-resolved",
        command.index,
        `step ${command.index} ${command.op} never resolved`,
      ),
    ];
  }),
  ...trace.stuck.map((stuck) =>
    violate(
      "liveness.timeout-missed",
      stuck.step,
      `step ${stuck.command} ${stuck.op} was still pending 25s of clock after it was made, past every timeout`,
    ),
  ),
];
