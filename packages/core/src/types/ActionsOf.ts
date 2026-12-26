/**
 * Derives action names and their validators from one definition.
 *
 * @example
 * ```ts
 * type Actions = ActionsOf<typeof AppSchema.message>;
 * ```
 */
export type ActionsOf<TEntry> = TEntry extends { "~standard": object }
  ? Record<never, never>
  : TEntry extends { actions: infer TActions }
    ? TActions
    : Record<never, never>;
