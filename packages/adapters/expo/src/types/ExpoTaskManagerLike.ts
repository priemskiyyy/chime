import type { NotificationTaskPayload } from "expo-notifications";
import type * as TaskManager from "expo-task-manager";
import type { TaskManagerTaskExecutor } from "expo-task-manager";

/**
 * The part of `expo-task-manager` the adapter calls, restricted to Expo's
 * documented notification payload. The module itself satisfies it.
 *
 * @example
 * ```ts
 * import * as TaskManager from "expo-task-manager";
 *
 * const manager: ExpoTaskManagerLike = TaskManager;
 * ```
 */
export type ExpoTaskManagerLike = {
  defineTask: (
    name: string,
    executor: TaskManagerTaskExecutor<NotificationTaskPayload>,
  ) => ReturnType<typeof TaskManager.defineTask>;
  isTaskDefined: typeof TaskManager.isTaskDefined;
};
