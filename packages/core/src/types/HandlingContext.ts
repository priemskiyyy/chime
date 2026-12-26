/**
 * What the consumer receives with each interaction. It is scoped to one
 * attempt and makes no guarantee across processes.
 *
 * @example
 * ```ts
 * chime.interactions.consume(
 *   async (interaction, { signal }) => {
 *     await sendReply(interaction, signal);
 *   },
 *   { ready: true },
 * );
 * ```
 */
export type HandlingContext = {
  /**
   * Aborts when the attempt is abandoned: timeout, scope change or disposal.
   */
  signal: AbortSignal;
  /**
   * A key that is the same for a repeated delivery of the same native event,
   * to deduplicate side effects, or `null` when the SDK gave no stable id.
   */
  idempotency: { key: string } | null;
};
