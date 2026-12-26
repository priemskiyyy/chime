import { ChimeError } from "src/utils/ChimeError";
import { assertUnreachable } from "src/utils/common/assertUnreachable";
import { noop } from "src/utils/common/noop";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { WorldStep } from "src/world/types/WorldStep";

type ConsumerStep = Extract<
  WorldStep,
  {
    kind: "consume" | "consumer" | "consumer.dispose" | "retry" | "discard";
  }
>;

export const applyConsumerStep = (run: ScriptRun, step: ConsumerStep) => {
  const { world, trace, consumer, interactions } = run;
  const { chime } = world;

  if (step.kind === "consume") {
    const live = consumer.live;
    let code: string | null = null;

    world.record("consumer", "app", `consume ${step.ready}/${step.scope}`);

    if (!live) {
      consumer.live = true;
      consumer.ready = step.ready;
    }

    try {
      consumer.registration = chime.interactions.consume(run.handler, {
        ready: step.ready,
        scope: step.scope,
      });
    } catch (error) {
      code = error instanceof ChimeError ? error.code : "OTHER";

      if (!live) {
        consumer.live = false;
        consumer.ready = false;
      }
    }

    trace.consumes.push({
      tick: world.next(),
      code,
      live,
      disposed: world.disposed,
    });

    return;
  }

  if (step.kind === "consumer") {
    world.record("consumer", "app", `context ${step.ready}/${step.scope}`);

    if (consumer.live && !world.disposed) {
      consumer.ready = step.ready;
    }

    consumer.registration?.update({ ready: step.ready, scope: step.scope });

    return;
  }

  if (step.kind === "consumer.dispose") {
    world.record("consumer", "app", "dispose");
    consumer.registration?.dispose();
    consumer.registration = null;
    consumer.live = false;
    consumer.ready = false;

    return;
  }

  if (step.kind === "retry") {
    const parked = chime.interactions
      .get()
      .find(({ state }) => state === "failed" || state === "uncertain");

    const delivery = interactions.get(parked?.id ?? "");

    if (parked === undefined || delivery === undefined) {
      return;
    }

    trace.retried.set(delivery, (trace.retried.get(delivery) ?? 0) + 1);
    chime.interactions.retry(parked.id, { uncertain: true }).catch(noop);

    return;
  }

  if (step.kind === "discard") {
    const parked = chime.interactions
      .get()
      .find(({ state }) => state !== "handling");

    const delivery = interactions.get(parked?.id ?? "");

    if (parked === undefined || delivery === undefined) {
      return;
    }

    trace.discarded.add(delivery);
    chime.interactions.discard(parked.id).catch(noop);

    return;
  }

  assertUnreachable(step);
};
