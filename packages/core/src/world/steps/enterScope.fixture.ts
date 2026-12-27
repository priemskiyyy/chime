import type { ScriptRun } from "src/world/types/ScriptRun";

// The application is about to name a scope. Who is named stays, also when the consumer leaves.
export const enterScope = (
  { world, trace, consumer, interactions }: ScriptRun,
  scope: string | null,
) => {
  const left = consumer.scope;

  if (left === scope) {
    return;
  }

  consumer.scope = scope;

  if (left === null) {
    return;
  }

  trace.leavings.push({
    tick: world.next(),
    scope: left,
    queued: world.chime.interactions
      .get()
      .flatMap(({ id }) => interactions.get(id) ?? []),
  });
};
