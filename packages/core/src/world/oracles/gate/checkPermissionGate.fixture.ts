import { PERMISSION_GATE_TIMEOUT } from "src/utils/constants/limits";
import { violate } from "src/world/oracles/violate.fixture";
import { getGateSdkCalls } from "src/world/trace/commands/getGateSdkCalls.fixture";
import { isGatedCommand } from "src/world/trace/commands/isGatedCommand.fixture";
import { getAnsweredCalls } from "src/world/trace/getAnsweredCalls.fixture";
import { isPermissionReadOpen } from "src/world/trace/permission/isPermissionReadOpen.fixture";
import { isPromptOpen } from "src/world/trace/permission/isPromptOpen.fixture";
import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const isDenied = (call: SdkCall) =>
  call.outcome === "ok" && call.authorization === "denied";

export const checkPermissionGate = (trace: Trace): Violation[] =>
  trace.commands.flatMap((command) => {
    if (!isGatedCommand(command)) {
      return [];
    }

    const [call] = getGateSdkCalls(trace, command);
    const label = `step ${command.index} ${command.op}`;
    const refused = command.resolved?.outcome.code === "PERMISSION_REQUIRED";
    const decided = call?.invoked ?? command.resolved?.tick ?? null;

    if (decided === null || (call === undefined && !refused)) {
      return [];
    }

    const answers = getAnsweredCalls(
      trace,
      ["permission.read", "permission.request"],
      decided,
    );

    const freshAnswers = answers.filter(
      (answer) => (answer.sampled ?? 0) >= command.issued,
    );

    const prompting = isPromptOpen(trace, {
      from: command.issued,
      to: decided,
    });

    if (refused && prompting) {
      return [];
    }

    const bounded =
      call !== undefined &&
      call.clock - command.clock >= PERMISSION_GATE_TIMEOUT;

    // A read already in flight at issue may be the one the gate joined, so a later answer from another command cannot be pinned on it.
    const joinable = isPermissionReadOpen(trace, command.issued);

    const fresh = joinable ? undefined : freshAnswers.at(-1);
    const older = answers.at(-1);
    const truthDenied = command.truth.permission === "denied";

    const name = (kind: string) => {
      if (prompting) {
        return "gate.open-prompt";
      }

      return kind;
    };

    const violations: Violation[] = [];

    if (
      call !== undefined &&
      fresh !== undefined &&
      freshAnswers.every(isDenied)
    ) {
      violations.push(
        violate(
          name("gate.submitted-while-denied"),
          command.index,
          `${label}: reached the SDK although the world answered denied to a read taken after the command was made (tick ${fresh.sampled})`,
        ),
      );
    }

    if (
      refused &&
      fresh !== undefined &&
      !freshAnswers.some(isDenied) &&
      !truthDenied
    ) {
      violations.push(
        violate(
          name("gate.false-denial"),
          command.index,
          `${label}: refused although the world answered ${fresh.outcome === "ok" ? fresh.authorization : "unreadable"} to a read taken after the command was made`,
        ),
      );
    }

    if (fresh !== undefined) {
      return violations;
    }

    const joined =
      joinable ||
      (older !== undefined && (older.delivered ?? 0) > command.issued);

    const source =
      older === undefined
        ? "no read at all"
        : `${joined ? "a read already in flight" : "a cached answer"} sampled at tick ${older.sampled} (${older.outcome === "ok" ? older.authorization : "unreadable"})`;

    const stale = joined ? "gate.stale-join" : "gate.stale-cache";

    if (call !== undefined && truthDenied && !bounded) {
      violations.push(
        violate(
          name(older === undefined && !joined ? "gate.unread" : stale),
          command.index,
          `${label}: reached the SDK from ${source}, but the world said denied when the command was made (tick ${command.issued})`,
        ),
      );
    }

    if (refused && !truthDenied) {
      violations.push(
        violate(
          name(stale),
          command.index,
          `${label}: refused from ${source}, but the world said ${command.truth.permission} when the command was made (tick ${command.issued})`,
        ),
      );
    }

    return violations;
  });
