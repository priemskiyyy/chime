import type { TaskSlot } from "src/types/TaskSlot";

declare global {
  var __priemskiyyy_chime_expo_tasks_v1:
    WeakMap<object, Map<string, TaskSlot>> | undefined;
}

export {};
