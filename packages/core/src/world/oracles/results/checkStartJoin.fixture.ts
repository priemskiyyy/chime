import { violate } from "src/world/oracles/violate.fixture";
import type { Command } from "src/world/types/Command";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const isFailure = (command: Command) =>
  command.resolved?.outcome.status === "failed" ||
  command.resolved?.outcome.status === "error";

export const checkStartJoin = (trace: Trace): Violation[] => {
  const violations: Violation[] = [];

  for (const call of trace.calls) {
    const ready = trace.calls.some(
      (other) =>
        other.op === "ready" &&
        other.outcome === "ok" &&
        (other.delivered ?? Infinity) < call.invoked,
    );

    // The press that opened the app is captured during the start, and it is no command.
    if (call.op !== "ready" && call.op !== "initial" && !ready) {
      violations.push(
        violate(
          "start.sdk-before-ready",
          null,
          `the SDK was called for ${call.op} at tick ${call.invoked} before it answered ready`,
        ),
      );
    }
  }

  for (const command of trace.commands) {
    const { resolved } = command;

    if (
      command.phase !== "starting" ||
      resolved === null ||
      command.op === "start" ||
      command.op === "present"
    ) {
      continue;
    }

    const start = trace.commands
      .filter(({ op, issued }) => op === "start" && issued < command.issued)
      .at(-1);

    const code = resolved.outcome.code;
    const label = `step ${command.index} ${command.op}`;

    if (code === "RUNTIME_NOT_STARTED") {
      violations.push(
        violate(
          "start.join-refused",
          command.index,
          `${label}: made while start was in flight but refused as not started`,
        ),
      );
    }

    if (
      start?.resolved?.outcome.status !== "failed" ||
      !isFailure(command) ||
      code === "TIMEOUT" ||
      code === "DISPOSED" ||
      (code === "CANCELLED" && command.aborted !== null) ||
      code === start.resolved.outcome.code
    ) {
      continue;
    }

    violations.push(
      violate(
        "start.join-code",
        command.index,
        `${label}: made while start was in flight, start failed with ${start.resolved.outcome.code} but the command failed with ${code}`,
      ),
    );
  }

  return violations;
};
