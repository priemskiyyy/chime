import type { RuntimeStatus } from "@priemskiyyy/chime";

import { useObservableValue } from "src/hooks/internal/useObservableValue";
import { useChime } from "src/hooks/useChime";

const IDLE_STATUS: RuntimeStatus = Object.freeze({
  state: "idle",
  error: null,
});

const getServerStatus = (): RuntimeStatus => IDLE_STATUS;

/**
 * Observes the provider's Chime runtime: `idle`, `starting`, `active`,
 * `failed` or `disposed`. It observes only, and never starts or disposes
 * anything. On the server and the hydrating render it reads `idle`.
 *
 * @example
 * ```tsx
 * const status = useChimeStatus();
 *
 * if (status.state === "failed") console.warn(status.error.code);
 * ```
 */
export const useChimeStatus = (): RuntimeStatus =>
  useObservableValue(useChime().status, getServerStatus);
