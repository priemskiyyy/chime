/**
 * Derives a definition's wire input.
 *
 * @example
 * ```ts
 * type Input = InputOf<typeof AppSchema.reminder>;
 * ```
 */
export type InputOf<TEntry> = TEntry extends {
  "~standard": { types?: infer TTypes };
}
  ? NonNullable<TTypes> extends { input: infer TInput }
    ? TInput
    : never
  : TEntry extends { schema: infer TValidator }
    ? InputOf<TValidator>
    : never;
