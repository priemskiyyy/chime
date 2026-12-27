import { enterScope } from "src/world/steps/enterScope.fixture";
import { releaseConsumer } from "src/world/steps/releaseConsumer.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

// What an application does when somebody leaves: it names nobody, and then its screen with the consumer goes away.
export const signOut = (run: ScriptRun) => {
  const { world, trace, consumer } = run;
  const { registration } = consumer;

  world.record("consumer", "app", "sign out");

  // There is none, or `consume` has not given it out yet.
  if (registration === null) {
    return;
  }

  trace.fences.push({ tick: world.next() });

  if (consumer.live && !world.disposed) {
    consumer.ready = false;
    enterScope(run, null);
  }

  registration.update({ ready: false, scope: null });

  // A handler that is stopped can register the next consumer.
  if (consumer.registration === registration) {
    releaseConsumer(run);
  }
};
