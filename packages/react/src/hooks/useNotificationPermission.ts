import type { PermissionSnapshot } from "@priemskiyyy/chime";

import { useObservableValue } from "src/hooks/internal/useObservableValue";
import { useChime } from "src/hooks/useChime";

const UNINITIALIZED_PERMISSION: PermissionSnapshot = Object.freeze({
  status: "uninitialized",
  authorization: "unknown",
  canAsk: "unknown",
  settings: Object.freeze({
    alert: "unknown",
    sound: "unknown",
    badge: "unknown",
  }),
  checked: null,
  refreshing: false,
  error: null,
});

const getServerPermission = (): PermissionSnapshot => UNINITIALIZED_PERMISSION;

/**
 * Observes the last known OS notification settings. It reads passively and
 * never prompts: request permission from an explicit user action. On the
 * server and the hydrating render it reads `uninitialized`.
 *
 * @example
 * ```tsx
 * const permission = useNotificationPermission();
 *
 * if (permission.authorization === "denied") return <OpenSettings />;
 * ```
 */
export const useNotificationPermission = (): PermissionSnapshot =>
  useObservableValue(useChime().permissions, getServerPermission);
