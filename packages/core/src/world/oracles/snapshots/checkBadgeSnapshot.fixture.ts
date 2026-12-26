import { violate } from "src/world/oracles/violate.fixture";
import { getAbandonedBadgeReads } from "src/world/trace/badge/getAbandonedBadgeReads.fixture";
import { getLateBadgeWrites } from "src/world/trace/badge/getLateBadgeWrites.fixture";
import { clampToDisposal } from "src/world/trace/clampToDisposal.fixture";
import { getAnsweredCalls } from "src/world/trace/getAnsweredCalls.fixture";
import { isFrozenAfterDispose } from "src/world/trace/isFrozenAfterDispose.fixture";
import type { SdkOp } from "src/world/types/SdkOp";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const OPS: SdkOp[] = ["badge.read", "badge.set"];

export const checkBadgeSnapshot = (trace: Trace): Violation[] => {
  const abandoned = getAbandonedBadgeReads(trace);
  const late = getLateBadgeWrites(trace);

  return trace.observations.flatMap((observation) => {
    if (
      observation.outstanding.badge !== 0 ||
      isFrozenAfterDispose(trace, observation.tick, OPS)
    ) {
      return [];
    }

    const until = clampToDisposal(trace, observation.tick);

    const answers = getAnsweredCalls(trace, OPS, until).filter(
      (call) =>
        call.outcome === "ok" &&
        !abandoned.includes(call) &&
        !late.settled.includes(call),
    );

    const expected = answers.at(-1)?.badge ?? null;

    const alternative =
      answers.filter((call) => !late.racing.includes(call)).at(-1)?.badge ??
      null;

    if (
      observation.badge.value === expected ||
      observation.badge.value === alternative
    ) {
      return [];
    }

    return [
      violate(
        "badge.snapshot",
        observation.step,
        `after step ${observation.step}: badge.get() says ${observation.badge.value}, the world's last badge answer was ${expected}`,
      ),
    ];
  });
};
