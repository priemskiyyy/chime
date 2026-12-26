import type { ExecutionContext } from "src/types/ExecutionContext";
import type { NativeObservation } from "src/types/NativeObservation";

/**
 * What the `foreground` policy is told besides the notification: where the
 * application is running, and who decides whether the OS shows this
 * notification. It is the policy's second argument.
 *
 * @example
 * ```ts
 * const decide = (context: ForegroundContext): ForegroundDecision => {
 *   if (context.presentation === "provider-controlled") {
 *     return { action: "delegate" };
 *   }
 *
 *   return { action: "present" };
 * };
 * ```
 */
export type ForegroundContext = {
  /**
   * The reading of the `execution` option when the notification arrived.
   */
  execution: ExecutionContext;
  /**
   * Who decides whether the OS shows it: the provider, the application, or
   * nobody the runtime can tell.
   */
  presentation: NativeObservation["presentation"];
};
