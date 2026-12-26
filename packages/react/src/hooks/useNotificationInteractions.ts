import type { InteractionSummary } from "@priemskiyyy/chime";

import { useObservableValue } from "src/hooks/internal/useObservableValue";
import { useChime } from "src/hooks/useChime";

const NO_INTERACTIONS: InteractionSummary[] = [];

Object.freeze(NO_INTERACTIONS);

const getServerInteractions = (): InteractionSummary[] => NO_INTERACTIONS;

/**
 * Observes the queue of foreground presses and actions as safe summaries,
 * without their data. Consuming them belongs to one component, through
 * `useNotificationConsumer`. On the server and the hydrating render it reads
 * an empty queue.
 *
 * @example
 * ```tsx
 * const interactions = useNotificationInteractions();
 * const failed = interactions.filter(({ state }) => state === "failed");
 * ```
 */
export const useNotificationInteractions = (): InteractionSummary[] =>
  useObservableValue(useChime().interactions, getServerInteractions);
