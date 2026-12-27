import { getPhase } from "src/world/runner/getPhase.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const recordFinale = (run: ScriptRun) => {
  const { world, trace } = run;
  const { chime } = world;

  const unread = world.unread();

  trace.unread = unread === null ? null : { delivery: unread };
  trace.finale = {
    clock: world.truth.clock,
    pending: chime.interactions
      .get()
      .filter(({ state }) => state === "pending" || state === "handling")
      .length,
    able: getPhase(run) === "active",
    settled: {
      permission: chime.permissions.get().authorization,
      token: chime.push.get().endpoints[0]?.value ?? null,
      badge: chime.badge.get().value,
      truth: world.snapshot(),
    },
  };
};
