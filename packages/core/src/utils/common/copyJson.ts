import type { JsonValue } from "src/types/JsonValue";
import type { ProtocolLimits } from "src/types/ProtocolLimits";
import { ChimeError } from "src/utils/ChimeError";

export const copyJson = (
  input: JsonValue,
  limits: ProtocolLimits,
): JsonValue => {
  const ancestors = new Set<object>();
  let visited = 0;

  const copy = (value: JsonValue, depth: number): JsonValue => {
    if (depth > limits.depth) {
      throw new ChimeError({
        code: "INVALID_PAYLOAD",
        operation: "json.depth",
      });
    }

    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "boolean"
    ) {
      return value;
    }

    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        throw new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: "json.number",
        });
      }

      return value;
    }

    if (typeof value !== "object" || ancestors.has(value)) {
      throw new ChimeError({
        code: "INVALID_PAYLOAD",
        operation: "json.value",
      });
    }

    const prototype: unknown = Object.getPrototypeOf(value);

    // Another realm, such as the one of `fetch` in a test with Jest, has an `Object.prototype` of its own.
    if (
      !Array.isArray(value) &&
      prototype !== null &&
      Object.getPrototypeOf(prototype) !== null
    ) {
      throw new ChimeError({
        code: "INVALID_PAYLOAD",
        operation: "json.object",
      });
    }

    ancestors.add(value);

    const keys = Object.keys(value);

    visited += keys.length;

    if (
      visited > limits.entries ||
      Object.getOwnPropertySymbols(value).length > 0
    ) {
      throw new ChimeError({
        code: "INVALID_PAYLOAD",
        operation: "json.entries",
      });
    }

    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);

      if (descriptor?.get !== undefined || descriptor?.set !== undefined) {
        throw new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: "json.accessor",
        });
      }
    }

    if (Array.isArray(value)) {
      const values: JsonValue[] = value;

      if (
        keys.length !== values.length ||
        keys.some((key, index) => key !== String(index))
      ) {
        throw new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: "json.array",
        });
      }

      const result = values.map((entry) => copy(entry, depth + 1));

      ancestors.delete(value);
      Object.freeze(result);

      return result;
    }

    const result: { [key: string]: JsonValue } = {};

    for (const [key, entry] of Object.entries(value)) {
      if (entry === undefined) {
        throw new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: "json.undefined",
        });
      }

      Object.defineProperty(result, key, {
        value: copy(entry, depth + 1),
        enumerable: true,
      });
    }

    ancestors.delete(value);

    return Object.freeze(result);
  };

  return copy(input, 0);
};
