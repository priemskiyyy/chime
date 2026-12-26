import { ChimeError } from "src/utils/ChimeError";
import type { JsonValue } from "src/types/JsonValue";
import type { ProtocolLimits } from "src/types/ProtocolLimits";
import type { WireEnvelope } from "src/types/WireEnvelope";
import { isRecord } from "src/utils/common/isRecord";

export const validateEnvelope = (
  input: JsonValue,
  limits: ProtocolLimits,
): WireEnvelope | "unsupported-version" => {
  if (!isRecord(input)) {
    throw new ChimeError({
      code: "INVALID_PAYLOAD",
      operation: "decode.envelope",
    });
  }

  if (input.v !== 1) {
    if (
      typeof input.v === "number" &&
      Number.isInteger(input.v) &&
      input.v > 1
    ) {
      return "unsupported-version";
    }

    throw new ChimeError({
      code: "INVALID_PAYLOAD",
      operation: "decode.version",
    });
  }

  if (
    typeof input.type !== "string" ||
    input.type.length === 0 ||
    input.type.length > limits.identifier
  ) {
    throw new ChimeError({ code: "INVALID_PAYLOAD", operation: "decode.type" });
  }

  const event = input.event;

  if (
    !isRecord(event) ||
    typeof event.id !== "string" ||
    event.id.length === 0 ||
    event.id.length > limits.identifier ||
    input.data === undefined
  ) {
    throw new ChimeError({
      code: "INVALID_PAYLOAD",
      operation: "decode.event",
    });
  }

  const envelope: WireEnvelope = {
    v: 1,
    type: input.type,
    event: Object.freeze({ id: event.id }),
    data: input.data,
  };

  for (const field of ["created", "expires"] satisfies Array<
    "created" | "expires"
  >) {
    const timestamp = input[field];

    if (timestamp === undefined) {
      continue;
    }

    if (
      !isRecord(timestamp) ||
      typeof timestamp.at !== "number" ||
      !Number.isFinite(timestamp.at)
    ) {
      throw new ChimeError({
        code: "INVALID_PAYLOAD",
        operation: `decode.${field}`,
      });
    }

    envelope[field] = Object.freeze({ at: timestamp.at });
  }

  const audience = input.audience;

  if (audience !== undefined) {
    if (!isRecord(audience)) {
      throw new ChimeError({
        code: "INVALID_PAYLOAD",
        operation: "decode.audience",
      });
    }

    envelope.audience = {};

    for (const field of ["account", "user"] satisfies Array<
      "account" | "user"
    >) {
      const identity = audience[field];

      if (identity === undefined) {
        continue;
      }

      if (
        !isRecord(identity) ||
        typeof identity.id !== "string" ||
        identity.id.length === 0 ||
        identity.id.length > limits.identifier
      ) {
        throw new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: `decode.audience.${field}`,
        });
      }

      envelope.audience[field] = Object.freeze({ id: identity.id });
    }

    Object.freeze(envelope.audience);
  }

  return Object.freeze(envelope);
};
