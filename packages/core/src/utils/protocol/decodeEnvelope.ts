import { ChimeError } from "src/utils/ChimeError";
import { PROTOCOL_LIMITS } from "src/utils/constants/limits";
import { parseEnvelope } from "src/utils/protocol/parseEnvelope";
import type { DecodeResult } from "src/types/DecodeResult";
import type { JsonValue } from "src/types/JsonValue";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import { getEntry } from "src/utils/internal/schema/getEntry";
import { validateWithSchema } from "src/utils/internal/schema/validateWithSchema";

/**
 * Decodes and synchronously validates an envelope without native
 * dependencies. A message over 4,096 bytes of UTF-8 is `unrecognized`.
 *
 * @example
 * ```ts
 * const result = decodeEnvelope(schema, data.chime);
 * ```
 */
export function decodeEnvelope<TSchema extends NotificationSchema>(
  schema: TSchema,
  encoded: JsonValue | undefined,
): DecodeResult<NotificationOf<TSchema>>;

// Restores the relation between a notification type and its validated output, which a lookup by name erases.
export function decodeEnvelope(
  schema: NotificationSchema,
  encoded: JsonValue | undefined,
): DecodeResult<NotificationOf<NotificationSchema>> {
  try {
    const envelope = parseEnvelope(encoded, PROTOCOL_LIMITS);

    if (typeof envelope === "string") {
      return { status: "unrecognized", reason: envelope };
    }

    const definition = getEntry(schema, envelope.type);

    if (definition === undefined) {
      return { status: "unrecognized", reason: "unknown-type" };
    }

    const validator =
      "~standard" in definition ? definition : definition.schema;

    const result = validateWithSchema(validator, envelope.data);

    if (result.status === "invalid") {
      return result;
    }

    return {
      status: "valid",
      envelope,
      notification: Object.freeze({
        type: envelope.type,
        data: result.value,
        event: envelope.event,
        content: Object.freeze({}),
        ref: null,
        expires: envelope.expires ?? null,
        created: envelope.created ?? null,
        audience: envelope.audience ?? null,
      }),
    };
  } catch (error) {
    if (error instanceof ChimeError) {
      return { status: "invalid", error };
    }

    return {
      status: "invalid",
      error: new ChimeError({ code: "INVALID_PAYLOAD", operation: "decode" }),
    };
  }
}
