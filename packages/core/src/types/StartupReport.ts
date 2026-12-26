import type { Failure } from "src/types/Failure";

/**
 * How `start` ended. `active` means the native resources are acquired; it
 * does not imply notification permission or a push token.
 *
 * @example
 * ```ts
 * const startup = await chime.start();
 *
 * if (startup.status === "failed") {
 *   console.log(startup.error.code);
 * }
 * ```
 */
export type StartupReport = { status: "active" } | Failure;
