import type { NotificationTaskPayload } from "expo-notifications";
import type { TaskManagerTaskBody } from "expo-task-manager";

/**
 * The one executor behind a task definition that cannot be removed. Each
 * runtime swaps `run` in and clears it again when it is released.
 *
 * @example
 * ```ts
 * const slot: TaskSlot = { run: null };
 * ```
 */
export type TaskSlot = {
  run:
    | ((body: TaskManagerTaskBody<NotificationTaskPayload>) => Promise<void>)
    | null;
};
