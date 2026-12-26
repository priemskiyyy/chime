import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import { PERMISSION_GATE_TIMEOUT } from "src/utils/constants/limits";
import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkGateBound = (trace: Trace): Violation[] =>
  trace.commands.flatMap((command) => {
    const { resolved } = command;

    if (
      (command.op !== "display" && command.op !== "schedule") ||
      command.phase !== "active" ||
      resolved?.outcome.code !== "TIMEOUT"
    ) {
      return [];
    }

    const reached = trace.calls.some(
      (call) => call.command === command.index && call.invoked > command.issued,
    );

    // The clock stood between the gate's bound and the operation timeout while the command waited.
    const inZone = trace.changes.some(
      ({ what, tick, value }) =>
        what === "clock" &&
        tick > command.issued &&
        tick < resolved.tick &&
        Number(value) >= command.clock + PERMISSION_GATE_TIMEOUT &&
        Number(value) < command.clock + DEFAULT_OPERATION_TIMEOUT,
    );

    if (reached || !inZone || trace.timers !== "fake") {
      return [];
    }

    return [
      violate(
        "gate.bound-missed",
        command.index,
        `step ${command.index} ${command.op} timed out after ${resolved.clock - command.clock}ms without reaching the SDK; the permission gate's bound is ${PERMISSION_GATE_TIMEOUT}ms`,
      ),
    ];
  });
