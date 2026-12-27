import type { JsonValue } from "src/types/JsonValue";
import type { ProtocolLimits } from "src/types/ProtocolLimits";
import type { WireEnvelope } from "src/types/WireEnvelope";
import { ChimeError } from "src/utils/ChimeError";
import { copyJson } from "src/utils/common/copyJson";
import { getUtf8Size } from "src/utils/common/getUtf8Size";
import { parseJson } from "src/utils/common/parseJson";
import { validateEnvelope } from "src/utils/protocol/validateEnvelope";

export const parseEnvelope = (
  encoded: JsonValue | undefined,
  limits: ProtocolLimits,
): WireEnvelope | "missing-envelope" | "unsupported-version" => {
  if (encoded === undefined) {
    return "missing-envelope";
  }

  if (typeof encoded !== "string" || getUtf8Size(encoded) > limits.bytes) {
    throw new ChimeError({
      code: "INVALID_PAYLOAD",
      operation: "decode.bytes",
    });
  }

  const input = copyJson(parseJson(encoded), limits);

  return validateEnvelope(input, limits);
};
