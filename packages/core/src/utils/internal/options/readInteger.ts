import { ChimeError } from "src/utils/ChimeError";

export const readInteger = (
  value: number,
  { name, min, max }: { name: string; min: number; max: number },
) => {
  if (Number.isSafeInteger(value) && value >= min && value <= max) {
    return value;
  }

  throw new ChimeError({
    code: "INVALID_CONFIGURATION",
    operation: `configuration.${name}`,
    message: `${name} must be a whole number from ${min} to ${max}.`,
  });
};
