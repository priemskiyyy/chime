import { ChimeError } from "src/utils/ChimeError";
import type { JsonValue } from "src/types/JsonValue";
import type { StandardSchema } from "src/types/StandardSchema";
import type { ValidationResult } from "src/types/ValidationResult";
import { noop } from "src/utils/common/noop";

const invalidPayload = (): ValidationResult<never> => ({
  status: "invalid",
  error: new ChimeError({ code: "INVALID_PAYLOAD", operation: "validate" }),
});

export const validateWithSchema = <TOutput>(
  schema: StandardSchema<JsonValue, TOutput>,
  input: JsonValue,
): ValidationResult<TOutput> => {
  try {
    const result = schema["~standard"].validate(input);

    if ("then" in result && typeof result.then === "function") {
      Promise.resolve(result).catch(noop);

      return {
        status: "invalid",
        error: new ChimeError({
          code: "ASYNC_VALIDATION_UNSUPPORTED",
          operation: "validate",
        }),
      };
    }

    if ("issues" in result && result.issues !== undefined) {
      return invalidPayload();
    }

    if ("value" in result) {
      return { status: "valid", value: result.value };
    }

    return invalidPayload();
  } catch {
    return invalidPayload();
  }
};
