/**
 * JSON input kept on the wire, before schema transformations.
 *
 * @example
 * ```ts
 * const input: JsonValue = { message: "hello" };
 * ```
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue | undefined };
