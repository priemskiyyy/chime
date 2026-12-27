import type { Trace } from "src/world/types/Trace";

/** Whether the person whose press this is has left before that moment: the one it came under, or the one whose handler has begun it. */
export const isPersonGone = (trace: Trace, index: number, until: number) => {
  const owners = [
    ...trace.deliveries.filter((delivery) => delivery.index === index),
    ...trace.handlerCalls.filter(({ delivery }) => delivery === index),
  ];

  return owners.some((owner) =>
    trace.leavings.some(
      ({ tick, scope }) =>
        scope === owner.scope && owner.tick < tick && tick < until,
    ),
  );
};
