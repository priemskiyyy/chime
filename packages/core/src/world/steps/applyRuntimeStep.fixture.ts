import { assertUnreachable } from "src/utils/common/assertUnreachable";
import { disposeRuntime } from "src/world/runner/disposeRuntime.fixture";
import { issueCommand } from "src/world/runner/issueCommand.fixture";
import { getPermissionOutcome } from "src/world/runner/outcomes/getPermissionOutcome.fixture";
import { getPushOutcome } from "src/world/runner/outcomes/getPushOutcome.fixture";
import { getStartOutcome } from "src/world/runner/outcomes/getStartOutcome.fixture";
import { trackCommand } from "src/world/runner/trackCommand.fixture";
import { startSecond } from "src/world/steps/startSecond.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { WorldStep } from "src/world/types/WorldStep";

type RuntimeStep = Extract<
  WorldStep,
  {
    kind:
      | "start"
      | "dispose"
      | "second"
      | "inside"
      | "permissions.request"
      | "permissions.refresh"
      | "permissions.get"
      | "push.register"
      | "push.refresh";
  }
>;

export const applyRuntimeStep = (
  run: ScriptRun,
  step: RuntimeStep,
  index: number,
) => {
  const { chime } = run.world;

  if (step.kind === "start") {
    trackCommand(
      run,
      issueCommand(run, index, "start"),
      chime.start(),
      getStartOutcome,
    );

    return;
  }

  if (step.kind === "dispose") {
    disposeRuntime(run);

    return;
  }

  if (step.kind === "second") {
    startSecond(run);

    return;
  }

  if (step.kind === "inside") {
    run.reactions.planned = { act: step.act, index };

    return;
  }

  if (step.kind === "permissions.request") {
    trackCommand(
      run,
      issueCommand(run, index, "permissions.request"),
      chime.permissions.request(),
      getPermissionOutcome,
    );

    return;
  }

  if (step.kind === "permissions.refresh") {
    trackCommand(
      run,
      issueCommand(run, index, "permissions.refresh"),
      chime.permissions.refresh(),
      getPermissionOutcome,
    );

    return;
  }

  if (step.kind === "permissions.get") {
    chime.permissions.get();

    return;
  }

  if (step.kind === "push.register") {
    trackCommand(
      run,
      issueCommand(run, index, "push.register"),
      chime.push.register(),
      getPushOutcome,
    );

    return;
  }

  if (step.kind === "push.refresh") {
    trackCommand(
      run,
      issueCommand(run, index, "push.refresh"),
      chime.push.refresh(),
      getPushOutcome,
    );

    return;
  }

  assertUnreachable(step);
};
