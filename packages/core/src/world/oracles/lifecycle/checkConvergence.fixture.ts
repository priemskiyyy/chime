import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkConvergence = (trace: Trace): Violation[] => {
  const settled = trace.finale?.settled;

  if (settled === undefined) {
    return [];
  }

  const { truth } = settled;

  const domains = [
    {
      kind: "converge.permission",
      name: "permissions",
      said: settled.permission,
      held: truth.permission,
    },
    {
      kind: "converge.push",
      name: "push",
      said: settled.token,
      held: truth.token,
    },
    {
      kind: "converge.badge",
      name: "badge",
      said: settled.badge,
      held: truth.badge,
    },
  ];

  return domains.flatMap(({ kind, name, said, held }) => {
    if (said === held) {
      return [];
    }

    return [
      violate(
        kind,
        null,
        `after the world calmed and a refresh, ${name}.get() says ${said} but the world holds ${held}`,
      ),
    ];
  });
};
