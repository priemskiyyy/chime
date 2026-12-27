import type { Delivery } from "src/world/types/Delivery";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const recordDelivery = (
  { world, trace, consumer, background }: ScriptRun,
  index: number,
  how: Delivery["how"],
) => {
  trace.deliveries.push({
    index,
    how,
    tick: world.next(),
    clock: world.truth.clock,
    scope: consumer.scope,
    acquired: world.acquired(),
    registered: background.registered,
    disposed: world.disposed,
  });
};
