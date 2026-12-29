import { violate } from "src/world/oracles/violate.fixture";
import { getExecutionChange } from "src/world/trace/getExecutionChange.fixture";
import { isPromptOpen } from "src/world/trace/permission/isPromptOpen.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkForegroundReread = (trace: Trace): Violation[] => {
  const violations: Violation[] = [];
  const disposal = trace.disposal?.tick ?? Infinity;
  let execution = { phase: "foreground", interaction: "available" };

  for (const change of trace.changes) {
    if (change.what !== "execution") {
      continue;
    }

    const before = execution;

    execution = getExecutionChange(change.value);

    const resumed =
      execution.phase === "foreground" &&
      execution.interaction !== "unavailable" &&
      (before.phase === "background" || before.interaction === "unavailable");

    const active = trace.commands.some(
      ({ op, resolved }) =>
        op === "start" &&
        resolved?.outcome.status === "active" &&
        resolved.tick < change.tick,
    );

    if (!resumed || !active || change.tick > disposal) {
      continue;
    }

    const next = [
      ...trace.changes.map(({ tick }) => tick),
      ...trace.commands.map(({ issued }) => issued),
      ...trace.deliveries.map(({ tick }) => tick),
      ...trace.observations.map(({ tick }) => tick),
    ].filter(
      (tick) =>
        tick > change.tick &&
        // Who is told of the return can act before the read, because telling comes first.
        !trace.reactions.some(({ from, to }) => from < tick && tick < to),
    );

    const limit = Math.min(...next);

    // Who is told of the return can also end the Chime.
    if (disposal < limit) {
      continue;
    }

    const read = trace.calls.some(
      (call) =>
        // A prompt that is asked for in the same moment reads it as well.
        (call.op === "permission.read" || call.op === "permission.request") &&
        call.invoked > change.tick &&
        call.invoked < limit,
    );

    // An open prompt reads it as well. An older read does not, because it can have been answered before the return.
    if (read || isPromptOpen(trace, { from: change.tick, to: change.tick })) {
      continue;
    }

    violations.push(
      violate(
        "foreground.no-reread",
        null,
        `the app came back from ${before.phase}/${before.interaction} (tick ${change.tick}) and the runtime never read the permission again`,
      ),
    );
  }

  return violations;
};
