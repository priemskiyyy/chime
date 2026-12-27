import { checkFailureOutcome } from "src/world/oracles/results/checkFailureOutcome.fixture";
import { checkSuccessOutcome } from "src/world/oracles/results/checkSuccessOutcome.fixture";
import { violate } from "src/world/oracles/violate.fixture";
import { getCommandCalls } from "src/world/trace/commands/getCommandCalls.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkCommandOutcomes = (trace: Trace): Violation[] =>
  trace.commands.flatMap((command) => {
    const { resolved } = command;

    if (command.op === "start" || resolved === null) {
      return [];
    }

    const { outcome } = resolved;
    const calls = getCommandCalls(trace, command);
    const label = `step ${command.index} ${command.op}`;
    const failed = outcome.status === "failed" || outcome.status === "error";
    const code = outcome.code;

    if (outcome.status === "rejected") {
      return [
        violate(
          "command.rejected",
          command.index,
          `${label}: the promise rejected with ${code}`,
        ),
      ];
    }

    if (command.phase === "disposed") {
      if (failed && code === "DISPOSED" && calls.length === 0) {
        return [];
      }

      return [
        violate(
          "after-dispose.not-refused",
          command.index,
          `${label}: made after dispose but resolved ${outcome.status}/${code} with ${calls.length} SDK calls`,
        ),
      ];
    }

    const started = trace.commands.some(
      (other) =>
        other.op === "start" &&
        other.issued > command.issued &&
        other.issued < resolved.tick,
    );

    if (
      command.op !== "present" &&
      !started &&
      (command.phase === "unstarted" || command.phase === "failed")
    ) {
      if (
        failed &&
        (code === "RUNTIME_NOT_STARTED" ||
          code === "DISPOSED" ||
          (code === "CANCELLED" && command.aborted !== null)) &&
        calls.length === 0
      ) {
        return [];
      }

      return [
        violate(
          "before-start.not-refused",
          command.index,
          `${label}: made while the runtime was ${command.phase} but resolved ${outcome.status}/${code} with ${calls.length} SDK calls`,
        ),
      ];
    }

    const judged = { command, resolved, calls };

    if (
      outcome.status === "submitted" ||
      outcome.status === "ready" ||
      outcome.status === "unknown"
    ) {
      return checkSuccessOutcome(trace, judged);
    }

    return checkFailureOutcome(trace, judged);
  });
