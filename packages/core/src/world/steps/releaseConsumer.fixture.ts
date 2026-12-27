import type { ScriptRun } from "src/world/types/ScriptRun";

// It forgets the registration before it ends it, because a handler that is stopped can register the next one.
export const releaseConsumer = ({ world, trace, consumer }: ScriptRun) => {
  const { registration } = consumer;

  // There is none, or `consume` has not given it out yet.
  if (registration === null) {
    return;
  }

  trace.fences.push({ tick: world.next() });
  consumer.registration = null;
  consumer.live = false;
  consumer.ready = false;
  registration.dispose();
};
