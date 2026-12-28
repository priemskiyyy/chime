import { assertUnreachable } from "src/utils/common/assertUnreachable";
import { noop } from "src/utils/common/noop";
import { issueCommand } from "src/world/runner/issueCommand.fixture";
import { getMessageIndex } from "src/world/runner/messages/getMessageIndex.fixture";
import { getNativeObservation } from "src/world/runner/messages/getNativeObservation.fixture";
import { getSubmissionOutcome } from "src/world/runner/outcomes/getSubmissionOutcome.fixture";
import { reactInside } from "src/world/runner/reactInside.fixture";
import { recordDelivery } from "src/world/runner/recordDelivery.fixture";
import { trackCommand } from "src/world/runner/trackCommand.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { WorldStep } from "src/world/types/WorldStep";

type BackgroundStep = Extract<
  WorldStep,
  { kind: "register-background" | "background" }
>;

export const applyBackgroundStep = (
  run: ScriptRun,
  step: BackgroundStep,
  index: number,
) => {
  const { world, trace, background } = run;

  if (step.kind === "register-background") {
    if (background.registered) {
      return;
    }

    background.registered = true;
    background.present = step.present;
    world.chime
      .registerBackgroundHandler(async (event, context) => {
        if (event.kind !== "received") {
          return;
        }

        const delivery = getMessageIndex(
          event.notification.data.conversation.id,
        );

        trace.background.push({
          delivery,
          tick: world.next(),
          disposed: world.disposed,
        });
        context.signal.addEventListener("abort", () => reactInside(run));
        reactInside(run);

        if (background.present) {
          const command = issueCommand(run, delivery, "present");
          const presenting = context.present({ title: "bg" });

          trackCommand(run, command, presenting, getSubmissionOutcome);
          await presenting;
        }
      })
      .then((result) => {
        if (result.status === "failed") {
          background.registered = false;
        }
      })
      .catch(noop);

    return;
  }

  if (step.kind === "background") {
    if (!world.hasSink()) {
      return;
    }

    recordDelivery(run, index, "background");
    world.mock
      .background(getNativeObservation(index, `background-${index}`))
      .catch(noop);

    return;
  }

  assertUnreachable(step);
};
