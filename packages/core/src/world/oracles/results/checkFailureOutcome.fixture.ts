import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import { violate } from "src/world/oracles/violate.fixture";
import { isCarriedBadgeError } from "src/world/trace/badge/isCarriedBadgeError.fixture";
import { isGatedCommand } from "src/world/trace/commands/isGatedCommand.fixture";
import { isSnapshotCommand } from "src/world/trace/commands/isSnapshotCommand.fixture";
import type { JudgedCommand } from "src/world/types/JudgedCommand";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkFailureOutcome = (
  trace: Trace,
  { command, resolved, calls }: JudgedCommand,
): Violation[] => {
  const { outcome } = resolved;
  const failed = outcome.status === "failed" || outcome.status === "error";

  if (!failed || isSnapshotCommand(command)) {
    return [];
  }

  const label = `step ${command.index} ${command.op}`;
  const code = outcome.code;
  const elapsed = resolved.clock - command.clock;
  const disposal = trace.disposal?.tick ?? Number.POSITIVE_INFINITY;

  if (isCarriedBadgeError(trace, command)) {
    return [
      violate(
        "badge.carried-error",
        command.index,
        `${label}: failed with ${code}, the error the snapshot already carried, although its own SDK read succeeded`,
      ),
    ];
  }

  const rejected = calls.some(({ outcome: result }) => result === "rejected");

  const accepted = calls.some(
    (call) =>
      call.outcome === "ok" && (call.delivered ?? Infinity) < resolved.tick,
  );

  const startFailure = trace.commands.some(
    (start) =>
      start.op === "start" &&
      start.resolved?.outcome.status === "failed" &&
      start.issued < resolved.tick &&
      start.resolved.outcome.code === code,
  );

  const explained =
    (code === "PERMISSION_REQUIRED" && isGatedCommand(command)) ||
    (code === "NATIVE_REJECTION" &&
      (rejected ||
        startFailure ||
        (command.op === "present" &&
          trace.calls.some(
            (call) => call.op === "ready" && call.outcome === "rejected",
          )))) ||
    (code === "DISPOSED" && disposal <= resolved.tick) ||
    (code === "RUNTIME_NOT_STARTED" &&
      (command.phase === "unstarted" || command.phase === "failed")) ||
    // The start and the background registration can run out of time together, and that closes the SDK under a handler that presents.
    (code === "RUNTIME_NOT_STARTED" &&
      command.op === "present" &&
      trace.commands.some(
        (start) =>
          start.op === "start" &&
          start.resolved?.outcome.status === "failed" &&
          start.resolved.clock <= resolved.clock,
      )) ||
    (code === "TIMEOUT" && elapsed >= DEFAULT_OPERATION_TIMEOUT) ||
    (code === "CANCELLED" && command.aborted !== null) ||
    (code === "CANCELLED" &&
      command.op === "present" &&
      (elapsed >= DEFAULT_OPERATION_TIMEOUT || disposal <= resolved.tick)) ||
    (code === "INVALID_TRIGGER" &&
      command.trigger !== null &&
      resolved.clock >= command.trigger) ||
    (code === "OUTCOME_UNKNOWN" &&
      (command.op === "dismiss" || command.op === "cancel") &&
      trace.calls.some(
        (other) =>
          other.mode === "hold" &&
          other.ref === command.ref &&
          !calls.includes(other) &&
          // Of two commands in one tick the first reaches the SDK only after the second was made.
          other.invoked < resolved.tick,
      )) ||
    (code === "OUTCOME_UNKNOWN" &&
      command.op === "badge.set" &&
      trace.calls.some(
        (other) =>
          other.mode === "hold" &&
          other.op === "badge.set" &&
          !calls.includes(other) &&
          other.invoked < resolved.tick,
      )) ||
    (startFailure && code !== null);

  const violations: Violation[] = [];

  if (!explained) {
    violations.push(
      violate(
        "result.unexplained-failure",
        command.index,
        `${label}: failed with ${code} (elapsed ${elapsed}ms, phase ${command.phase}), which the world did not cause`,
      ),
    );
  }

  if (accepted && code !== "DISPOSED" && code !== "TIMEOUT") {
    violations.push(
      violate(
        "result.failed-despite-accepted",
        command.index,
        `${label}: failed with ${code} although the SDK had accepted the call`,
      ),
    );
  }

  return violations;
};
