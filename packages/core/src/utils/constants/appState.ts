import type { ExecutionContext } from "src/types/ExecutionContext";

/**
 * How `appState` reads the state strings of React Native's `AppState`. A
 * state outside this table, such as `extension` or `unknown`, is unknown
 * visibility.
 *
 * @example
 * ```ts
 * const visibility = APP_STATE_VISIBILITY.get("active") ?? "unknown";
 * ```
 */
export const APP_STATE_VISIBILITY = new Map<
  string,
  ExecutionContext["visibility"]
>([
  ["active", "active"],
  ["inactive", "inactive"],
  ["background", "background"],
]);
