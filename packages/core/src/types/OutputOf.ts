/**
 * Derives a definition's validated output.
 *
 * @example
 * ```ts
 * type Output = OutputOf<typeof AppSchema.reminder>;
 * ```
 */
export type OutputOf<TEntry> = TEntry extends {
  "~standard": { types?: infer TTypes };
}
  ? NonNullable<TTypes> extends { output: infer TOutput }
    ? TOutput
    : never
  : TEntry extends { schema: infer TValidator }
    ? OutputOf<TValidator>
    : never;
