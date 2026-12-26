import { violate } from "src/world/oracles/violate.fixture";
import { isGatedCommand } from "src/world/trace/commands/isGatedCommand.fixture";
import { isPermissionReadOpen } from "src/world/trace/permission/isPermissionReadOpen.fixture";
import { isPromptOpen } from "src/world/trace/permission/isPromptOpen.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkGateRefusals = (trace: Trace): Violation[] =>
  trace.commands.flatMap((command) => {
    const { resolved } = command;

    if (
      resolved?.outcome.code !== "PERMISSION_REQUIRED" ||
      !isGatedCommand(command)
    ) {
      return [];
    }

    const label = `step ${command.index} ${command.op}`;

    if (isPromptOpen(trace, { from: resolved.tick, to: resolved.tick })) {
      return [
        violate(
          "gate.refused-while-prompting",
          command.index,
          `${label}: refused while a permission prompt was open, which the gate never waits for`,
        ),
      ];
    }

    const founded = trace.calls.some(
      (call) =>
        (call.op === "permission.read" || call.op === "permission.request") &&
        call.outcome === "ok" &&
        call.authorization === "denied" &&
        (call.delivered ?? Infinity) <= resolved.tick &&
        ((call.delivered ?? 0) > command.issued ||
          isPermissionReadOpen(trace, command.issued)),
    );

    if (founded) {
      return [];
    }

    const kind = isPromptOpen(trace, {
      from: command.issued,
      to: resolved.tick,
    })
      ? "gate.stale-through-prompt"
      : "gate.refusal-unfounded";

    return [
      violate(
        kind,
        command.index,
        `${label}: refused with PERMISSION_REQUIRED but the world never answered denied to a read the gate could have used`,
      ),
    ];
  });
