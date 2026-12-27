import { assertUnreachable } from "src/utils/common/assertUnreachable";
import { applyBackgroundStep } from "src/world/steps/applyBackgroundStep.fixture";
import { applyConsumerStep } from "src/world/steps/applyConsumerStep.fixture";
import { applyDeliveryStep } from "src/world/steps/applyDeliveryStep.fixture";
import { applyPresentationStep } from "src/world/steps/applyPresentationStep.fixture";
import { applyRuntimeStep } from "src/world/steps/applyRuntimeStep.fixture";
import { applyWorldChangeStep } from "src/world/steps/applyWorldChangeStep.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { WorldStep } from "src/world/types/WorldStep";

export const applyStep = (run: ScriptRun, step: WorldStep, index: number) => {
  if (
    step.kind === "permission" ||
    step.kind === "answer" ||
    step.kind === "token" ||
    step.kind === "badge-world" ||
    step.kind === "execution" ||
    step.kind === "clock" ||
    step.kind === "mode" ||
    step.kind === "release"
  ) {
    applyWorldChangeStep(run.world, step);

    return;
  }

  if (
    step.kind === "start" ||
    step.kind === "dispose" ||
    step.kind === "second" ||
    step.kind === "inside" ||
    step.kind === "permissions.request" ||
    step.kind === "permissions.refresh" ||
    step.kind === "permissions.get" ||
    step.kind === "push.register" ||
    step.kind === "push.refresh"
  ) {
    applyRuntimeStep(run, step, index);

    return;
  }

  if (
    step.kind === "display" ||
    step.kind === "schedule" ||
    step.kind === "dismiss" ||
    step.kind === "cancel" ||
    step.kind === "badge.set" ||
    step.kind === "badge.refresh" ||
    step.kind === "abort"
  ) {
    applyPresentationStep(run, step, index);

    return;
  }

  if (
    step.kind === "sign-out" ||
    step.kind === "consume" ||
    step.kind === "consumer" ||
    step.kind === "consumer.dispose" ||
    step.kind === "retry" ||
    step.kind === "discard"
  ) {
    applyConsumerStep(run, step);

    return;
  }

  if (
    step.kind === "launch" ||
    step.kind === "late-press" ||
    step.kind === "press" ||
    step.kind === "act" ||
    step.kind === "duplicate" ||
    step.kind === "receive" ||
    step.kind === "fire"
  ) {
    applyDeliveryStep(run, step, index);

    return;
  }

  if (step.kind === "register-background" || step.kind === "background") {
    applyBackgroundStep(run, step, index);

    return;
  }

  assertUnreachable(step);
};
