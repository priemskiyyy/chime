import { recordStuckCommands } from "src/world/runner/recordStuckCommands.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const observeRuntime = (run: ScriptRun, step: number) => {
  const { world, trace, interactions } = run;
  const { chime } = world;
  const permission = chime.permissions.get();
  const push = chime.push.get();
  const badge = chime.badge.get();

  trace.observations.push({
    tick: world.next(),
    step,
    clock: world.truth.clock,
    permission: {
      authorization: permission.authorization,
      canAsk: permission.canAsk,
      status: permission.status,
      refreshing: permission.refreshing,
    },
    push: {
      tokens: push.endpoints.map(({ value }) => value),
      status: push.status,
    },
    badge: {
      value: badge.value,
      status: badge.status,
      checked: badge.checked?.at ?? null,
      error: badge.error?.code ?? null,
    },
    interactions: chime.interactions.get().map((summary) => ({
      id: summary.id,
      delivery: interactions.get(summary.id) ?? null,
      state: summary.state,
      attempts: summary.attempts,
    })),
    outstanding: {
      permission: world.outstanding(["permission-read", "permission-request"]),
      push: world.outstanding(["push"]),
      badge: world.outstanding(["badge-read", "badge-set"]),
    },
  });

  if (trace.timers !== "fake") {
    return;
  }

  recordStuckCommands(run, step);
};
