/**
 * What the application is doing, in the shape of `pulse.state` from
 * `@priemskiyyy/pulse`, so that observable is the `execution` option as it is.
 * Any source of the same shape works.
 *
 * @example
 * ```ts
 * const execution: ExecutionContext = {
 *   phase: "foreground",
 *   interaction: "available",
 * };
 * ```
 */
export type ExecutionContext = {
  /**
   * Whether the app is in front. Only `background` holds interactions back.
   */
  phase: "foreground" | "background" | "unknown";
  /**
   * Whether the person can use the app right now. It is `unavailable` under a
   * system dialog on iOS and under the notification shade on Android, and
   * holds nothing back.
   */
  interaction: "available" | "unavailable" | "unknown";
};
