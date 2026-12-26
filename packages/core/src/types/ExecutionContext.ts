/**
 * What the native side knows about where the code is running. Whether the
 * application can act on an interaction stays the application's own call,
 * through the consumer's `ready`; a Chime holds interactions back only while
 * it knows the process is headless or the app is not in front.
 *
 * @example
 * ```ts
 * const execution: ExecutionContext = {
 *   runtime: "application",
 *   visibility: "active",
 * };
 * ```
 */
export type ExecutionContext = {
  /**
   * `application` for the app process, `headless` for a background task and
   * `unknown` when nothing reported.
   */
  runtime: "application" | "headless" | "unknown";
  /**
   * Whether the app is in front, `inactive` (transitioning), or behind.
   */
  visibility: "active" | "inactive" | "background" | "unknown";
};
