import { violate } from "src/world/oracles/violate.fixture";
import type { Delivery } from "src/world/types/Delivery";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

// The foreground policy is asked before the event is told, and an application that ends Chime there hears nothing more.
const isEndedInside = (trace: Trace, { tick }: Delivery) => {
  const end = trace.disposal?.tick ?? Infinity;

  const next = Math.min(
    ...trace.observations.flatMap((observation) => {
      if (observation.tick <= tick) {
        return [];
      }

      return [observation.tick];
    }),
  );

  return (
    end > tick &&
    end < next &&
    trace.reactions.some(({ from, to }) => from < end && end < to)
  );
};

export const checkReceiveCounts = (trace: Trace): Violation[] =>
  trace.deliveries.flatMap((delivery) => {
    const label = `step ${delivery.index} ${delivery.how}`;

    if (delivery.how === "receive") {
      const events = trace.received.filter(
        ({ delivery: index, origin }) =>
          index === delivery.index && origin === "remote",
      ).length;

      const expected = delivery.acquired && !delivery.disposed ? 1 : 0;

      if (events === expected || isEndedInside(trace, delivery)) {
        return [];
      }

      return [
        violate(
          "received.count",
          delivery.index,
          `${label} raised ${events} received events, expected ${expected}`,
        ),
      ];
    }

    if (delivery.how === "background") {
      const runs = trace.background.filter(
        ({ delivery: index }) => index === delivery.index,
      ).length;

      const expected =
        delivery.acquired && !delivery.disposed && delivery.registered ? 1 : 0;

      if (runs === expected) {
        return [];
      }

      return [
        violate(
          "background.count",
          delivery.index,
          `${label} ran the background handler ${runs} times, expected ${expected}`,
        ),
      ];
    }

    return [];
  });
