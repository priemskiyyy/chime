import { disposeRuntime } from "src/world/runner/disposeRuntime.fixture";
import { issueFinalCommands } from "src/world/runner/finale/issueFinalCommands.fixture";
import { recordFinale } from "src/world/runner/finale/recordFinale.fixture";
import { getPhase } from "src/world/runner/getPhase.fixture";
import { issueCommand } from "src/world/runner/issueCommand.fixture";
import { observeRuntime } from "src/world/runner/observeRuntime.fixture";
import { getStartOutcome } from "src/world/runner/outcomes/getStartOutcome.fixture";
import { settleMicrotasks } from "src/world/runner/settleMicrotasks.fixture";
import { trackCommand } from "src/world/runner/trackCommand.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const runFinale = async (run: ScriptRun, length: number) => {
  const { world, consumer } = run;
  const { chime } = world;

  if (getPhase(run) !== "active") {
    trackCommand(
      run,
      issueCommand(run, length, "start"),
      chime.start(),
      getStartOutcome,
    );
    await settleMicrotasks();
  }

  consumer.ready = true;
  world.record("consumer", "app", "finale");

  if (consumer.registration === null) {
    consumer.live = true;
    consumer.registration = chime.interactions.consume(run.handler, {
      ready: true,
      scope: consumer.scope,
    });
  }

  consumer.registration.update({ ready: true, scope: consumer.scope });
  world.releaseAll();
  await settleMicrotasks();
  observeRuntime(run, length + 1);

  const base = length + 2;

  issueFinalCommands(run, base);
  await settleMicrotasks();
  observeRuntime(run, base + 4);
  recordFinale(run);
  disposeRuntime(run);
};
