import { noop } from "src/utils/common/noop";
import { releaseConsumer } from "src/world/steps/releaseConsumer.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

// What an application does when nobody of the next session may see a press of this one: the consumer first, which parks the attempt that runs, and then everything that waits.
export const signOut = (run: ScriptRun) => {
  const { world, trace, interactions, dropped } = run;
  const waiting: string[] = [];

  world.record("consumer", "app", "sign out");
  releaseConsumer(run);

  for (const { id, state } of world.chime.interactions.get()) {
    // It runs for a consumer that is being registered in this very moment, and nobody can stop it yet.
    if (state === "handling") {
      continue;
    }

    const delivery = interactions.get(id);

    waiting.push(id);
    dropped.add(id);

    if (delivery !== undefined) {
      trace.discarded.add(delivery);
    }

    world.chime.interactions.discard(id).catch(noop);
  }

  trace.signOuts.push({ tick: world.next(), dropped: waiting });
};
