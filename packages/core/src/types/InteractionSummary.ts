/**
 * One queued press or action, without application data, reply text or
 * provider context, safe to render and to log.
 *
 * @example
 * ```ts
 * const failed = chime.interactions
 *   .get()
 *   .filter(({ state }) => state === "failed");
 * ```
 */
export type InteractionSummary = {
  /**
   * The id `retry` and `discard` take.
   */
  id: string;
  /**
   * The notification type the person acted on.
   */
  type: string;
  /**
   * Whether the person tapped the notification or used one of its buttons.
   */
  kind: "press" | "action";
  /**
   * `pending` waits for the consumer, `handling` is running, `failed` threw
   * and may be retried, and `uncertain` was abandoned mid-attempt, so it
   * needs `retry` with `uncertain: true` or `discard`.
   */
  state: "pending" | "handling" | "failed" | "uncertain";
  /**
   * When the runtime saw the interaction.
   */
  captured: {
    /**
     * The instant, in epoch milliseconds from the Chime's clock.
     */
    at: number;
  };
  /**
   * How many times a consumer has started on it.
   */
  attempts: number;
  /**
   * Why it is `failed` or `uncertain`, or `null`: `HANDLER_FAILED` when the
   * consumer threw, `OUTCOME_UNKNOWN` when an attempt was abandoned or ran
   * past its timeout and may have taken effect.
   */
  reason: "HANDLER_FAILED" | "OUTCOME_UNKNOWN" | null;
};
