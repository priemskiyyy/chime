import type { EncodeResult } from "src/types/EncodeResult";
import type { EnvelopeRequest } from "src/types/EnvelopeRequest";
import type { NotificationSchema } from "src/types/NotificationSchema";
import { ChimeError } from "src/utils/ChimeError";
import { copyJson } from "src/utils/common/copyJson";
import { getUtf8Size } from "src/utils/common/getUtf8Size";
import { PROTOCOL_LIMITS } from "src/utils/constants/limits";
import { getEntry } from "src/utils/internal/schema/getEntry";
import { validateWithSchema } from "src/utils/internal/schema/validateWithSchema";
import { validateEnvelope } from "src/utils/protocol/validateEnvelope";

/**
 * Encodes validated input, preserving it separately from transformed output.
 * An envelope over 4,096 bytes of UTF-8 is `invalid`.
 *
 * @example
 * ```ts
 * const encoded = encodeEnvelope(schema, { type: "reminder", event: { id: "e1" }, data: "break" });
 * ```
 */
export function encodeEnvelope<TSchema extends NotificationSchema>(
  schema: TSchema,
  request: EnvelopeRequest<TSchema>,
): EncodeResult;

// Restores, from the schema argument, the relation between a notification type and its data input, which a lookup by name erases.
export function encodeEnvelope(
  schema: NotificationSchema,
  request: EnvelopeRequest<NotificationSchema>,
): EncodeResult {
  try {
    const input = copyJson({ v: 1, ...request }, PROTOCOL_LIMITS);
    const envelope = validateEnvelope(input, PROTOCOL_LIMITS);

    if (typeof envelope === "string") {
      return {
        status: "invalid",
        error: new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: "encode.type",
        }),
      };
    }

    const entry = getEntry(schema, envelope.type);

    if (entry === undefined) {
      return {
        status: "invalid",
        error: new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: "encode.type",
        }),
      };
    }

    const result = validateWithSchema(
      "~standard" in entry ? entry : entry.schema,
      envelope.data,
    );

    if (result.status === "invalid") {
      return result;
    }

    const value = JSON.stringify(envelope);

    if (getUtf8Size(value) > PROTOCOL_LIMITS.bytes) {
      return {
        status: "invalid",
        error: new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: "encode.bytes",
        }),
      };
    }

    return { status: "encoded", value, envelope };
  } catch (error) {
    if (error instanceof ChimeError) {
      return { status: "invalid", error };
    }

    return {
      status: "invalid",
      error: new ChimeError({ code: "INVALID_PAYLOAD", operation: "encode" }),
    };
  }
}
