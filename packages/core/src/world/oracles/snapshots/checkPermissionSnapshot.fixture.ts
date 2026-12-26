import { violate } from "src/world/oracles/violate.fixture";
import { clampToDisposal } from "src/world/trace/clampToDisposal.fixture";
import { getAnsweredCalls } from "src/world/trace/getAnsweredCalls.fixture";
import { isFrozenAfterDispose } from "src/world/trace/isFrozenAfterDispose.fixture";
import type { SdkOp } from "src/world/types/SdkOp";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const OPS: SdkOp[] = ["permission.read", "permission.request"];

export const checkPermissionSnapshot = (trace: Trace): Violation[] =>
  trace.observations.flatMap((observation) => {
    if (
      observation.outstanding.permission !== 0 ||
      isFrozenAfterDispose(trace, observation.tick, OPS)
    ) {
      return [];
    }

    const until = clampToDisposal(trace, observation.tick);

    const label = `after step ${observation.step}`;

    const answers = getAnsweredCalls(trace, OPS, until).filter(
      ({ outcome }) => outcome === "ok",
    );

    const expected = answers.at(-1)?.authorization ?? "unknown";

    const canAsk =
      expected === "unknown"
        ? "unknown"
        : expected === "not-determined"
          ? "yes"
          : "no";

    const violations: Violation[] = [];

    if (observation.permission.canAsk !== canAsk) {
      violations.push(
        violate(
          "permissions.canAsk",
          observation.step,
          `${label}: permissions.get() says canAsk ${observation.permission.canAsk}, the world's last answer (${expected}) implies ${canAsk}`,
        ),
      );
    }

    if (observation.permission.authorization !== expected) {
      violations.push(
        violate(
          "permissions.snapshot",
          observation.step,
          `${label}: permissions.get() says ${observation.permission.authorization}, the world's last answer was ${expected}`,
        ),
      );
    }

    return violations;
  });
