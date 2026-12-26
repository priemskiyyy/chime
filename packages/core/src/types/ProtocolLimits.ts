/**
 * Resource limits, independent of a provider's complete payload budget.
 *
 * @example
 * ```ts
 * const limits: ProtocolLimits = { bytes: 4096, depth: 20, entries: 1024, identifier: 256 };
 * ```
 */
export type ProtocolLimits = {
  bytes: number;
  depth: number;
  entries: number;
  identifier: number;
};
