import type { DiagnosticCode } from "src/types/DiagnosticCode";

/**
 * A redacted fact about the runtime: a code and runtime-local counters, never
 * payloads, identifiers or provider text.
 *
 * @example
 * ```ts
 * chime.diagnostics.on((event) => {
 *   console.log(event.code);
 * });
 * ```
 */
export type DiagnosticEvent = {
  /**
   * Counts events from 1 within this Chime.
   */
  sequence: number;
  /**
   * When the event was recorded, as epoch milliseconds from the Chime's
   * clock.
   */
  timestamp: number;
  /**
   * What happened, such as `interaction.uncertain` or `observer.failed`.
   */
  code: DiagnosticCode;
};
