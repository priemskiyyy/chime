import { assertUnreachable } from "src/utils/common/assertUnreachable";
import type { World } from "src/world/types/World";
import type { WorldStep } from "src/world/types/WorldStep";

type WorldChangeStep = Extract<
  WorldStep,
  {
    kind:
      | "permission"
      | "answer"
      | "token"
      | "badge-world"
      | "execution"
      | "clock"
      | "mode"
      | "release";
  }
>;

export const applyWorldChangeStep = (world: World, step: WorldChangeStep) => {
  if (step.kind === "permission") {
    world.setPermission(step.value);

    return;
  }

  if (step.kind === "answer") {
    world.setAnswer(step.value);

    return;
  }

  if (step.kind === "token") {
    world.setToken(step.value, step.notify);

    return;
  }

  if (step.kind === "badge-world") {
    world.setBadge(step.value);

    return;
  }

  if (step.kind === "execution") {
    world.setExecution({
      runtime: step.runtime,
      visibility: step.visibility,
    });

    return;
  }

  if (step.kind === "clock") {
    world.advance(step.advance);

    return;
  }

  if (step.kind === "mode") {
    world.setMode(step.target, step.mode);

    return;
  }

  if (step.kind === "release") {
    world.release(step.target, step.order);

    return;
  }

  assertUnreachable(step);
};
