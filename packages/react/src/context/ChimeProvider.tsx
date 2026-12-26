import { ChimeError } from "@priemskiyyy/chime";

import { ChimeContext } from "src/context/ChimeContext";
import type { ChimeProviderProps } from "src/types/ChimeProviderProps";

/**
 * Publishes one Chime to the tree below, for the hooks of this package, and
 * does nothing else. Mounting it starts nothing and unmounting it disposes
 * nothing, so Strict Mode's double mount acquires no second native resource:
 * start the Chime where the application boots. It accepts a Chime over the
 * registered schema and any adapter, so a test mounts a component over the
 * mock; the hooks still type endpoints and native events by the registered
 * adapter. Passing the registration message that stands in for a Chime before
 * `Register` is augmented throws that message.
 *
 * @example
 * ```tsx
 * await chime.start();
 *
 * <ChimeProvider chime={chime}>
 *   <Application />
 * </ChimeProvider>
 *
 * const mock = createMockAdapter();
 * const testChime = new Chime({ adapter: mock.adapter, schema });
 *
 * render(
 *   <ChimeProvider chime={testChime}>
 *     <Application />
 *   </ChimeProvider>,
 * );
 * ```
 */
export const ChimeProvider = ({ chime, children }: ChimeProviderProps) => {
  if (typeof chime === "string") {
    throw new ChimeError({
      code: "INVALID_CONFIGURATION",
      operation: "ChimeProvider",
      message: chime,
    });
  }

  return (
    <ChimeContext.Provider value={chime}>{children}</ChimeContext.Provider>
  );
};
