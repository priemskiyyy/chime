import { INTERACTION_AGE } from "src/utils/constants/limits";
import { violate } from "src/world/oracles/violate.fixture";
import { isPersonGone } from "src/world/trace/isPersonGone.fixture";
import type { Delivery } from "src/world/types/Delivery";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const isParkedUntried = (trace: Trace, { index }: Delivery) =>
  trace.observations
    .at(-1)
    ?.interactions.some(
      ({ delivery, state }) => delivery === index && state === "uncertain",
    ) ?? false;

export const checkInteractionDelivery = (trace: Trace): Violation[] => {
  const violations = trace.deliveries.flatMap((delivery) => {
    if (
      delivery.how !== "launch" &&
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

    // The SDK gives the launch press out once, so it counts also when the start that asked for it has failed meanwhile.
    const live =
      (delivery.acquired || delivery.how === "launch") && !delivery.disposed;

    const expired =
      trace.finale !== null &&
      trace.finale.clock >= delivery.clock + INTERACTION_AGE;

    const isLetGo =
      trace.discarded.has(delivery.index) ||
      isPersonGone(trace, delivery.index, Infinity);

    if (
      trace.finale !== null &&
      live &&
      handled === 0 &&
      !expired &&
      !isLetGo &&
      isParkedUntried(trace, delivery)
    ) {
      found.push(
        violate(
          "interaction.parked-untried",
          delivery.index,
          `${label} is uncertain although no handler ever ran`,
        ),
      );
    } else if (
      trace.finale !== null &&
      live &&
      handled === 0 &&
      !expired &&
      !isLetGo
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

  const isRefused = trace.calls.some(
    ({ op, outcome }) => op === "initial" && outcome === "rejected",
  );

  if (trace.unread !== null && !isRefused) {
    violations.push(
      violate(
        "launch.unread",
        trace.unread.delivery,
        `the press of step ${trace.unread.delivery} opened the app, and nobody asked the SDK for it`,
      ),
    );
  }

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
