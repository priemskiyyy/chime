import type { JsonValue } from "src/types/JsonValue";

export const isRecord = (
  value: JsonValue | undefined,
): value is { [key: string]: JsonValue | undefined } =>
  value !== null && typeof value === "object" && !Array.isArray(value);
