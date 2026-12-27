import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import { violate } from "src/world/oracles/violate.fixture";
import { getCommandOps } from "src/world/trace/commands/getCommandOps.fixture";
import { isSnapshotCommand } from "src/world/trace/commands/isSnapshotCommand.fixture";
import type { JudgedCommand } from "src/world/types/JudgedCommand";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkSuccessOutcome = (
  trace: Trace,
  { command, resolved, calls }: JudgedCommand,
): Violation[] => {
  const { outcome } = resolved;
  const label = `step ${command.index} ${command.op}`;
  const elapsed = resolved.clock - command.clock;
  const disposal = trace.disposal?.tick ?? Number.POSITIVE_INFINITY;

  if (outcome.status === "unknown") {
    const hung = calls.some(({ mode }) => mode === "hold");

    const blocked = trace.calls.some(
      (other) =>
        other.mode === "hold" &&
        other.invoked < command.issued &&
        getCommandOps(command).includes(other.op),
    );

    const timedOut =
      trace.timers === "fake" && elapsed >= DEFAULT_OPERATION_TIMEOUT;

    const abandoned = disposal <= resolved.tick || command.aborted !== null;

    if ((hung && (timedOut || abandoned)) || blocked) {
      return [];
    }

    return [
      violate(
        "result.unknown-without-timeout",
        command.index,
        `${label}: resolved unknown, but the world answered the SDK call (modes ${calls.map(({ mode }) => mode).join(",")}) and ${elapsed}ms passed`,
      ),
    ];
  }

  if (isSnapshotCommand(command)) {
    return [];
  }

  const call = calls[0];

  if (
    call !== undefined &&
    call.outcome === "ok" &&
    (call.delivered ?? Infinity) <= resolved.tick
  ) {
    return [];
  }

  return [
    violate(
      "result.success-without-sdk",
      command.index,
      `${label}: resolved ${outcome.status} but the SDK never accepted a call (calls ${calls.length}, outcome ${call?.outcome})`,
    ),
  ];
};
