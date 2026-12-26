import type { JsonValue } from "src/types/JsonValue";
import type { SchemaResult } from "src/types/SchemaResult";

/**
 * Standard Schema v1 over JSON input, with inferred transformed output.
 *
 * @example
 * ```ts
 * const schema = z.object({ message: z.string() }) satisfies StandardSchema;
 * ```
 */
export type StandardSchema<TInput = JsonValue, TOutput = JsonValue | object> = {
  "~standard": {
    version: 1;
    vendor: string;
    types?: { input: TInput; output: TOutput } | undefined;
    validate: (
      input: JsonValue,
    ) => SchemaResult<TOutput> | PromiseLike<SchemaResult<TOutput>>;
  };
};
