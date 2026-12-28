import { violate } from "src/world/oracles/violate.fixture";
import { isDoubtTold } from "src/world/trace/badge/isDoubtTold.fixture";
import { isGivenUp } from "src/world/trace/badge/isGivenUp.fixture";
import type { Command } from "src/world/types/Command";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const isAlone = (trace: Trace, read: Command) =>
  trace.calls.every(
    (call) =>
      call.op !== "badge.read" ||
      call.invoked < read.issued ||
      call.invoked > (read.resolved?.tick ?? Infinity) ||
      (call.delivered ?? Infinity) < (read.resolved?.tick ?? 0),
  );

export const checkBadgeUnlock = (trace: Trace): Violation[] =>
  trace.commands.flatMap((command) => {
    if (
      command.op !== "badge.set" ||
      command.resolved?.outcome.code !== "OUTCOME_UNKNOWN"
    ) {
      return [];
    }

    const own = trace.calls.some(
      (call) => call.op === "badge.set" && call.command === command.index,
    );

    const stuck = trace.calls
      .filter(
        (call) =>
          call.op === "badge.set" &&
          call.mode === "hold" &&
          call.invoked < command.issued &&
          // The newest one that could stand in the way when this write was made.
          (call.delivered ?? Infinity) > command.issued,
      )
      .at(-1);

    if (own || stuck === undefined) {
      return [];
    }

    // A read settles a stuck write only when it was made after the write's timeout.
    const unlocking = trace.commands.find(
      (read) =>
        read.op === "badge.refresh" &&
        read.resolved?.outcome.status === "ready" &&
        read.issued > stuck.invoked &&
        isGivenUp(trace, stuck, { tick: read.issued, clock: read.clock }) &&
        isDoubtTold(trace, stuck, read.issued) &&
        read.resolved.tick < command.issued &&
        isAlone(trace, read),
    );

    if (unlocking === undefined) {
      return [];
    }

    return [
      violate(
        "badge.unlock-missed",
        command.index,
        `step ${command.index} badge.set was refused as unknown by a stuck write although step ${unlocking.index} read the count after the timeout and the world answered it`,
      ),
    ];
  });
