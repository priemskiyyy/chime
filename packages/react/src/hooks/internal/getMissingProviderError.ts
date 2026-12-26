import { ChimeError } from "@priemskiyyy/chime";

export const getMissingProviderError = () =>
  new ChimeError({
    code: "INVALID_CONFIGURATION",
    operation: "useChime",
    message:
      "Chime hooks must be used within a ChimeProvider. Render <ChimeProvider chime={chime}> above the component.",
  });
