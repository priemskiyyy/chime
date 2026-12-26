import type { ScriptRun } from "src/world/types/ScriptRun";

export const fireDueSchedule = ({ world, fired }: ScriptRun) => {
  const due = world.calls.find(
    (call) =>
      call.op === "schedule" &&
      call.outcome === "ok" &&
      call.trigger !== null &&
      call.trigger <= world.truth.clock &&
      call.ref !== null &&
      !world.calls.some(
        (other) =>
          other.op === "cancel" &&
          other.ref === call.ref &&
          other.outcome === "ok",
      ) &&
      !fired.has(call.ref),
  );

  const ref = due?.ref ?? null;

  if (ref === null || !world.hasSink()) {
    return;
  }

  fired.add(ref);

  try {
    world.mock.fire(ref);
  } catch {
    // The mock refuses a notification it no longer holds, which is not a fault.
    return;
  }
};
