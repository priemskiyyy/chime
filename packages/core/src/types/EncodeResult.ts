import type { ChimeError } from "src/utils/ChimeError";
import type { WireEnvelope } from "src/types/WireEnvelope";

/**
 * Encoding produces a bounded string or a validation failure.
 *
 * @example
 * ```ts
 * const result = encodeEnvelope(schema, request);
 * ```
 */
export type EncodeResult =
  | { status: "encoded"; value: string; envelope: WireEnvelope }
  | { status: "invalid"; error: ChimeError };
