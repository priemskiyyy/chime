import { assertUnreachable } from "src/utils/common/assertUnreachable";
import { commandOwner } from "src/world/fake/commandOwner.fixture";
import { issueCommand } from "src/world/runner/issueCommand.fixture";
import { getMessageId } from "src/world/runner/messages/getMessageId.fixture";
import { getMessageRequest } from "src/world/runner/messages/getMessageRequest.fixture";
import { getBadgeOutcome } from "src/world/runner/outcomes/getBadgeOutcome.fixture";
import { getSubmissionOutcome } from "src/world/runner/outcomes/getSubmissionOutcome.fixture";
import { trackCommand } from "src/world/runner/trackCommand.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { WorldStep } from "src/world/types/WorldStep";

type PresentationStep = Extract<
  WorldStep,
  {
    kind:
      | "display"
      | "schedule"
      | "dismiss"
      | "cancel"
      | "badge.set"
      | "badge.refresh"
      | "abort";
  }
>;

// The command that an `abort` ends, and the signal it hears it by.
const issueWithSignal = (
  run: ScriptRun,
  ...given: Parameters<typeof issueCommand> extends [ScriptRun, ...infer TRest]
    ? TRest
    : never
) => {
  const command = issueCommand(run, ...given);
  const controller = new AbortController();

  run.last = { command, controller };

  return { command, options: { signal: controller.signal } };
};

// With nothing displayed or scheduled yet the command still runs, against an id nothing was made under.
const getTargetRef = (refs: string[], target: number) =>
  refs[target % Math.max(1, refs.length)] ?? "n-";

export const applyPresentationStep = (
  run: ScriptRun,
  step: PresentationStep,
  index: number,
) => {
  const { world, displays, schedules } = run;
  const { chime } = world;

  if (step.kind === "display") {
    const { command, options } = issueWithSignal(run, index, "display", {
      ref: getMessageId(index),
    });

    displays.push(getMessageId(index));
    trackCommand(
      run,
      command,
      chime.display(getMessageRequest(index), options),
      getSubmissionOutcome,
    );

    return;
  }

  if (step.kind === "schedule") {
    const at = world.truth.clock + step.delay;

    const { command, options } = issueWithSignal(run, index, "schedule", {
      trigger: at,
      ref: getMessageId(index),
    });

    schedules.push(getMessageId(index));
    trackCommand(
      run,
      command,
      chime.schedule({ ...getMessageRequest(index), trigger: { at } }, options),
      getSubmissionOutcome,
    );

    return;
  }

  if (step.kind === "dismiss") {
    const ref = getTargetRef(displays, step.target);

    trackCommand(
      run,
      issueCommand(run, index, "dismiss", { ref }),
      chime.displayed.dismiss(ref),
      getSubmissionOutcome,
    );

    return;
  }

  if (step.kind === "cancel") {
    const ref = getTargetRef(schedules, step.target);

    trackCommand(
      run,
      issueCommand(run, index, "cancel", { ref }),
      chime.scheduled.cancel(ref),
      getSubmissionOutcome,
    );

    return;
  }

  if (step.kind === "badge.set") {
    const { command, options } = issueWithSignal(run, index, "badge.set");

    trackCommand(
      run,
      command,
      commandOwner.run(index, () => chime.badge.set(step.value, options)),
      getBadgeOutcome,
    );

    return;
  }

  if (step.kind === "badge.refresh") {
    trackCommand(
      run,
      issueCommand(run, index, "badge.refresh"),
      commandOwner.run(index, () => chime.badge.refresh()),
      getBadgeOutcome,
    );

    return;
  }

  if (step.kind === "abort") {
    const { last } = run;

    if (last === null || last.controller.signal.aborted) {
      return;
    }

    last.command.aborted = { tick: world.next() };
    last.controller.abort();

    return;
  }

  assertUnreachable(step);
};
