import { countCallsInFlight } from "src/world/trace/countCallsInFlight.fixture";
import type { Trace } from "src/world/types/Trace";

export const isPermissionReadOpen = (trace: Trace, tick: number) => {
  // A read begun since the last settle may be the one a later command joined, even if it has answered.
  const settled = Math.max(
    0,
    ...trace.observations.flatMap((observation) => {
      if (observation.tick >= tick) {
        return [];
      }

      return [observation.tick];
    }),
  );

  return (
    countCallsInFlight(trace, ["permission.read", "permission.request"], tick) >
      0 ||
    trace.calls.some(
      ({ op, invoked }) =>
        (op === "permission.read" || op === "permission.request") &&
        invoked > settled &&
        invoked < tick,
    ) ||
    trace.commands.some(
      ({ op, issued, resolved }) =>
        (op === "permissions.refresh" || op === "permissions.request") &&
        issued < tick &&
        (resolved === null || resolved.tick > tick),
    )
  );
};
