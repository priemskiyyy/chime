import { violate } from "src/world/oracles/violate.fixture";
import { clampToDisposal } from "src/world/trace/clampToDisposal.fixture";
import { getAnsweredCalls } from "src/world/trace/getAnsweredCalls.fixture";
import { isFrozenAfterDispose } from "src/world/trace/isFrozenAfterDispose.fixture";
import type { SdkOp } from "src/world/types/SdkOp";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const OPS: SdkOp[] = ["push.register", "push.refresh"];

export const checkPushSnapshot = (trace: Trace): Violation[] =>
  trace.observations.flatMap((observation) => {
    if (
      observation.outstanding.push !== 0 ||
      isFrozenAfterDispose(trace, observation.tick, OPS)
    ) {
      return [];
    }

    const until = clampToDisposal(trace, observation.tick);

    const answers = getAnsweredCalls(trace, OPS, until).flatMap((call) => {
      if (call.outcome !== "ok") {
        return [];
      }

      return [{ tick: call.sampled ?? 0, token: call.token }];
    });

    const notified = trace.changes.flatMap(({ what, cause, tick, value }) => {
      if (what !== "token" || cause !== "notify" || tick > until) {
        return [];
      }

      return [{ tick, token: String(value) }];
    });

    const latest = [...answers, ...notified]
      .sort((left, right) => left.tick - right.tick)
      .at(-1);

    const expected = latest === undefined ? [] : [latest.token];

    if (JSON.stringify(observation.push.tokens) === JSON.stringify(expected)) {
      return [];
    }

    return [
      violate(
        "push.snapshot",
        observation.step,
        `after step ${observation.step}: push.get() says ${JSON.stringify(observation.push.tokens)}, the world's last token was ${JSON.stringify(expected)}`,
      ),
    ];
  });
