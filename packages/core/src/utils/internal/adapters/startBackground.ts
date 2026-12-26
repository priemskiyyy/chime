import { ChimeError } from "src/utils/ChimeError";
import type { AdapterConnection } from "src/types/AdapterConnection";

export const startBackground = async (connection: AdapterConnection) => {
  if (connection.background === undefined) {
    throw new ChimeError({
      code: "INVALID_CONFIGURATION",
      operation: "background.implementation",
      message:
        "The adapter declares background support but its connection has no background function.",
    });
  }

  await connection.background();
};
