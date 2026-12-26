import type { BadgeSnapshot } from "@priemskiyyy/chime";

import { useObservableValue } from "src/hooks/internal/useObservableValue";
import { useChime } from "src/hooks/useChime";

const UNINITIALIZED_BADGE: BadgeSnapshot = Object.freeze({
  status: "uninitialized",
  value: null,
  checked: null,
  refreshing: false,
  error: null,
});

const getServerBadge = (): BadgeSnapshot => UNINITIALIZED_BADGE;

/**
 * Observes the app icon badge count as last read or written, with when
 * (`checked`) and whether a read or a write left it in doubt (`error`). It
 * never reads or writes the badge itself: call `chime.badge.refresh` or
 * `chime.badge.set`. On the server and the hydrating render it reads
 * `uninitialized`.
 *
 * @example
 * ```tsx
 * const badge = useNotificationBadge();
 *
 * return badge.status === "ready" ? <Count value={badge.value} /> : null;
 * ```
 */
export const useNotificationBadge = (): BadgeSnapshot =>
  useObservableValue(useChime().badge, getServerBadge);
