import { useContext } from "react";

import { ChimeContext } from "src/context/ChimeContext";
import { getMissingProviderError } from "src/hooks/internal/getMissingProviderError";
import type { RegisteredChime } from "src/types/Register";

/**
 * Returns the nearest provider's Chime, and throws when there is none.
 * Reading it starts nothing. Augment `Register` to type it.
 *
 * @example
 * ```tsx
 * const chime = useChime();
 *
 * const handleEnablePress = () => chime.permissions.request();
 * ```
 */
export const useChime = (): RegisteredChime => {
  const chime = useContext(ChimeContext);

  if (chime === undefined) {
    throw getMissingProviderError();
  }

  return chime;
};
