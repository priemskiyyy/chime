/**
 * The synchronous or eventual result defined by Standard Schema v1.
 *
 * @example
 * ```ts
 * const result: SchemaResult<string> = { value: "hello" };
 * ```
 */
export type SchemaResult<TOutput> =
  | { value: TOutput; issues?: undefined }
  | {
      issues: Iterable<{
        message: string;
        path?: Iterable<PropertyKey | { key: PropertyKey }> | undefined;
      }>;
    };
