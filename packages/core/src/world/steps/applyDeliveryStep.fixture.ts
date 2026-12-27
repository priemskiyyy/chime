import type { NativeInteraction } from "src/types/NativeInteraction";
import { assertUnreachable } from "src/utils/common/assertUnreachable";
import { issueCommand } from "src/world/runner/issueCommand.fixture";
import { getMessageData } from "src/world/runner/messages/getMessageData.fixture";
import { getNativeObservation } from "src/world/runner/messages/getNativeObservation.fixture";
import { recordDelivery } from "src/world/runner/recordDelivery.fixture";
import { canDeliverInteraction } from "src/world/steps/canDeliverInteraction.fixture";
import { fireDueSchedule } from "src/world/steps/fireDueSchedule.fixture";
import { pressLate } from "src/world/steps/pressLate.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { WorldStep } from "src/world/types/WorldStep";

type DeliveryStep = Extract<
  WorldStep,
  {
    kind:
      | "launch"
      | "late-press"
      | "press"
      | "act"
      | "duplicate"
      | "receive"
      | "fire";
  }
>;

export const applyDeliveryStep = (
  run: ScriptRun,
  step: DeliveryStep,
  index: number,
) => {
  const { world } = run;
  const { mock } = world;

  if (step.kind === "launch") {
    if (world.disposed || !world.canLaunch()) {
      return;
    }

    world.openWithPress({
      index,
      handleDelivery: () => recordDelivery(run, index, "launch"),
    });

    return;
  }

  if (step.kind === "late-press") {
    pressLate(run, index);

    return;
  }

  if (step.kind === "press") {
    if (!canDeliverInteraction(run)) {
      return;
    }

    recordDelivery(run, index, "press");
    mock.press({ type: "message", data: getMessageData(index) });

    return;
  }

  if (step.kind === "act") {
    if (!canDeliverInteraction(run)) {
      return;
    }

    recordDelivery(run, index, "act");
    mock.act({
      type: "message",
      data: getMessageData(index),
      action: "reply",
      input: "on my way",
    });

    return;
  }

  if (step.kind === "duplicate") {
    if (!canDeliverInteraction(run)) {
      return;
    }

    recordDelivery(run, index, "duplicate");

    const event: NativeInteraction = {
      ...getNativeObservation(index, `duplicate-${index}`),
      presentation: "provider-controlled",
      kind: "press",
      action: null,
      input: undefined,
    };

    mock.interaction(event);
    mock.interaction(event);

    return;
  }

  if (step.kind === "receive") {
    if (!world.hasSink()) {
      return;
    }

    recordDelivery(run, index, "receive");
    issueCommand(run, index, "present");
    mock.receive({
      type: "message",
      data: getMessageData(index),
      content: { title: `t${index}` },
      presentation: "application-controlled",
    });

    return;
  }

  if (step.kind === "fire") {
    fireDueSchedule(run);

    return;
  }

  assertUnreachable(step);
};
