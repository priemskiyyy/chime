import { INTERACTION_AGE } from "src/utils/constants/limits";
import { violate } from "src/world/oracles/violate.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

export const checkInteractionDelivery = (trace: Trace): Violation[] => {
  const violations = trace.deliveries.flatMap((delivery) => {
    if (
      delivery.how !== "press" &&
      delivery.how !== "act" &&
      delivery.how !== "duplicate"
    ) {
      return [];
    }

    const label = `step ${delivery.index} ${delivery.how}`;
    const found: Violation[] = [];

    const handled = trace.handlerCalls.filter(
      ({ delivery: index }) => index === delivery.index,
    ).length;

    const allowed = 1 + (trace.retried.get(delivery.index) ?? 0);

    if (handled > allowed) {
      found.push(
        violate(
          "interaction.twice",
          delivery.index,
          `${label} was handled ${handled} times, ${allowed} allowed`,
        ),
      );
    }

    const live = delivery.acquired && !delivery.disposed;

    const expired =
      trace.finale !== null &&
      trace.finale.clock >= delivery.clock + INTERACTION_AGE;

    if (
      trace.finale !== null &&
      live &&
      handled === 0 &&
      !expired &&
      !trace.discarded.has(delivery.index)
    ) {
      found.push(
        violate(
          "interaction.lost",
          delivery.index,
          `${label} was delivered to a started runtime and never handled, although the app ended able with a ready consumer`,
        ),
      );
    }

    return found;
  });

  if (trace.finale !== null && trace.finale.pending !== 0) {
    violations.push(
      violate(
        "interaction.pending-at-finale",
        null,
        `${trace.finale.pending} interactions were still pending or handling after the app ended able with a ready consumer`,
      ),
    );
  }

  return violations;
};
