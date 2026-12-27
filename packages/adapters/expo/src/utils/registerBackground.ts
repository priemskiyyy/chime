import { ChimeError } from "@priemskiyyy/chime";
import type { AdapterContext } from "@priemskiyyy/chime";
import type { NotificationTaskPayload } from "expo-notifications";
import type { TaskManagerTaskBody } from "expo-task-manager";
import type { ExpoAdapterOptions } from "src/types/ExpoAdapterOptions";
import type { ExpoEndpoint } from "src/types/ExpoEndpoint";
import type { ExpoEvent } from "src/types/ExpoEvent";
import type { ExpoLike } from "src/types/ExpoLike";
import type { TaskSlot } from "src/types/TaskSlot";
import { getInteraction } from "src/utils/getInteraction";
import { getTaskObservation } from "src/utils/getTaskObservation";
import { getTaskSlots } from "src/utils/getTaskSlots";
import type { Repeats } from "src/utils/Repeats";

// Async only so failures reject; the task is still defined before the first await.
export const registerBackground = async ({
  background,
  sdk,
  context,
  repeats,
}: {
  background: NonNullable<ExpoAdapterOptions<ExpoLike>["background"]>;
  sdk: ExpoLike;
  context: AdapterContext<ExpoEndpoint, ExpoEvent>;
  repeats: Repeats;
}): Promise<void> => {
  const { manager, task } = background;
  const slots = getTaskSlots();
  const tasks = slots.get(manager) ?? new Map<string, TaskSlot>();
  const known = tasks.get(task.id);

  if (known === undefined && manager.isTaskDefined(task.id)) {
    throw new ChimeError({
      code: "OWNERSHIP_CONFLICT",
      operation: "expo.background.task",
    });
  }

  if (!context.active()) {
    return undefined;
  }

  const slot = known ?? { run: null };

  const run = async ({
    data,
    error,
    executionInfo,
  }: TaskManagerTaskBody<NotificationTaskPayload>) => {
    if (error !== null && error !== undefined) {
      context.sink.error(
        new ChimeError({
          code: "NATIVE_REJECTION",
          operation: "expo.background.task",
        }),
      );

      return undefined;
    }

    // Android runs the task and then the live listeners for the same tap or push.
    if ("actionIdentifier" in data) {
      const interaction = getInteraction(
        data,
        sdk.DEFAULT_ACTION_IDENTIFIER,
        context,
        "live",
      );

      if (repeats.seen(interaction, context.now())) {
        return undefined;
      }

      return context.sink.background(interaction);
    }

    const observation = getTaskObservation(data, executionInfo.eventId);

    if (repeats.seen(observation, context.now())) {
      return undefined;
    }

    return context.sink.background(observation);
  };

  slot.run = run;
  context.cleanup(() => {
    if (slot.run === run) {
      slot.run = null;
    }
  });

  if (known === undefined) {
    manager.defineTask(task.id, async (body) => slot.run?.(body));
    tasks.set(task.id, slot);
    slots.set(manager, tasks);
  }

  if (!context.active()) {
    return undefined;
  }

  await sdk.registerTaskAsync(task.id);

  return undefined;
};
