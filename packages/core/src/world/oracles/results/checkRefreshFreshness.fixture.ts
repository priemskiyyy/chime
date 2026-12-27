import { violate } from "src/world/oracles/violate.fixture";
import { countCallsInFlight } from "src/world/trace/countCallsInFlight.fixture";
import { getFreshnessDomain } from "src/world/trace/getFreshnessDomain.fixture";
import { isPromptOpen } from "src/world/trace/permission/isPromptOpen.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkRefreshFreshness = (trace: Trace): Violation[] => {
  const violations: Violation[] = [];

  for (const command of trace.commands) {
    const domain = getFreshnessDomain(command);
    const { resolved } = command;

    if (
      domain === null ||
      resolved === null ||
      resolved.outcome.status !== "ready"
    ) {
      continue;
    }

    const prompting =
      command.op === "permissions.refresh" &&
      (countCallsInFlight(trace, ["permission.request"], command.issued) > 0 ||
        isPromptOpen(trace, { from: command.issued, to: command.issued }));

    const fresh = trace.calls.filter(
      (call) =>
        domain.ops.includes(call.op) &&
        call.outcome === "ok" &&
        (call.sampled ?? 0) >= command.issued &&
        (call.delivered ?? Number.POSITIVE_INFINITY) <= resolved.tick,
    );

    if (prompting || fresh.length > 0) {
      continue;
    }

    const allowed = new Set<string | number>([domain.truth(command)]);

    for (const change of trace.changes) {
      if (
        change.what === domain.change &&
        change.tick > command.issued &&
        change.tick < resolved.tick
      ) {
        allowed.add(change.value);
      }
    }

    const value = domain.value(command);

    if (value !== null && allowed.has(value)) {
      continue;
    }

    // An SDK that rejects has answered at once, while the command that asked it is still open and can be joined.
    const joined =
      countCallsInFlight(trace, domain.ops, command.issued) > 0 ||
      trace.commands.some(
        (other) =>
          other.op === command.op &&
          other.issued < command.issued &&
          (other.resolved?.tick ?? Infinity) > command.issued,
      );

    const interrupted = (trace.disposal?.tick ?? Infinity) <= resolved.tick;

    const superseded = trace.commands.some(
      (other) =>
        other !== command &&
        (getFreshnessDomain(other)?.name === domain.name ||
          (domain.name === "permissions" &&
            other.op === "permissions.request")) &&
        other.issued > command.issued &&
        other.issued < resolved.tick,
    );

    const getKind = () => {
      if (interrupted) {
        return "interrupted";
      }

      if (superseded) {
        return "superseded";
      }

      if (joined) {
        return "stale-join";
      }

      return "stale-view";
    };

    violations.push(
      violate(
        `${domain.name}.${getKind()}`,
        command.index,
        `step ${command.index} ${command.op} resolved ${String(value)} without a read taken after it was made, but the world held ${String(domain.truth(command))}`,
      ),
    );
  }

  return violations;
};
