import { DEFAULT_OPERATION_TIMEOUT } from "src/utils/constants/defaults";
import { violate } from "src/world/oracles/violate.fixture";
import type { Observation } from "src/world/types/Observation";
import type { SdkCall } from "src/world/types/SdkCall";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const getClockAfter = (trace: Trace, call: SdkCall, until: number) =>
  Math.max(
    call.clock,
    ...trace.changes.flatMap(({ what, tick, value }) => {
      if (what !== "clock" || tick < call.invoked || tick > until) {
        return [];
      }

      return [Number(value)];
    }),
  );

const check = (trace: Trace, observation: Observation): Violation[] => {
  const { badge } = observation;
  const label = `after step ${observation.step}`;

  const calls = trace.calls.filter(
    (call) =>
      (call.op === "badge.read" || call.op === "badge.set") &&
      call.invoked < observation.tick,
  );

  const last = calls.at(-1);

  if (last === undefined) {
    if (badge.status === "uninitialized" && badge.value === null) {
      return [];
    }

    return [
      violate(
        "badge.status",
        observation.step,
        `${label}: no badge call was made, yet badge.get() says ${badge.status} with ${badge.value}`,
      ),
    ];
  }

  const alone = calls.every(
    (call) => call === last || (call.delivered ?? Infinity) < last.invoked,
  );

  // When the clock moved a full timeout during the call, the command may have timed out, so the status is not pinned to the read's answer.
  const slow =
    getClockAfter(trace, last, observation.tick) - last.clock >=
    DEFAULT_OPERATION_TIMEOUT;

  if (last.op !== "badge.read" || !alone || slow) {
    return [];
  }

  if (last.outcome === "rejected" && badge.status !== "error") {
    return [
      violate(
        "badge.status",
        observation.step,
        `${label}: the last read was rejected by the world, yet badge.get() says ${badge.status}`,
      ),
    ];
  }

  if (last.outcome !== "ok") {
    return [];
  }

  const stamped =
    badge.checked !== null &&
    badge.checked >= last.clock &&
    badge.checked <= observation.clock;

  if (badge.status === "ready" && badge.error === null && stamped) {
    return [];
  }

  return [
    violate(
      "badge.status",
      observation.step,
      `${label}: the last read answered ${last.badge} alone, yet badge.get() says ${badge.status} (error ${badge.error}, checked ${badge.checked})`,
    ),
  ];
};

export const checkBadgeStatus = (trace: Trace): Violation[] => {
  const disposal = trace.disposal?.tick ?? Infinity;

  return trace.observations.flatMap((observation) => {
    if (observation.outstanding.badge > 0 || observation.tick > disposal) {
      return [];
    }

    return check(trace, observation);
  });
};
