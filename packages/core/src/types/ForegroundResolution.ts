/**
 * Adapters apply this resolution to the original native notification.
 *
 * @example
 * ```ts
 * const resolution: ForegroundResolution = "permit-original";
 * ```
 */
export type ForegroundResolution =
  "permit-original" | "suppress-original" | "delegate-original";
