import type { TaskSlot } from "src/types/TaskSlot";

// A native task definition cannot be removed, so each manager keeps one
// definition per task id and every later runtime swaps the executor behind it.
// The registry is a versioned global, like core's ownership registry, so a
// module evaluated again (fast refresh, a second installed copy) over the same
// manager still finds the definition it owns instead of reporting a conflict.
export const getTaskSlots = () => {
  const slots =
    globalThis.__priemskiyyy_chime_expo_tasks_v1 ??
    new WeakMap<object, Map<string, TaskSlot>>();

  globalThis.__priemskiyyy_chime_expo_tasks_v1 = slots;

  return slots;
};
