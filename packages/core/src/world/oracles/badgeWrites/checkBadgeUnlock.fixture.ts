import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import { violate } from "src/world/oracles/violate.fixture";
import { getBadgeWriteClock } from "src/world/trace/badge/getBadgeWriteClock.fixture";
import type { Command } from "src/world/types/Command";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const isAlone = (trace: Trace, read: Command) =>
  trace.calls.every(
    (call) =>
      call.op !== "badge.read" ||
      call.invoked < read.issued ||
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

    const { tick } = command.resolved;

    const own = trace.calls.some(
      (call) => call.op === "badge.set" && call.command === command.index,
    );

    const stuck = trace.calls
      .filter(
        (call) =>
          call.op === "badge.set" &&
          call.mode === "hold" &&
          call.invoked < command.issued &&
          (call.delivered ?? Infinity) > tick,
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
        read.clock - getBadgeWriteClock(trace, stuck) >=
          DEFAULT_OPERATION_TIMEOUT &&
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
