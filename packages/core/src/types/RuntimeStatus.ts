import type { ChimeError } from "src/utils/ChimeError";

/**
 * Where the runtime is in its lifetime: `idle` until `start`, `starting`,
 * `active`, `failed` with the error that stopped it, and `disposed` for good.
 * Permission and registration are separate snapshots.
 *
 * @example
 * ```ts
 * const { state } = chime.status.get();
 * ```
 */
export type RuntimeStatus =
  | { state: "idle" | "starting" | "active" | "disposed"; error: null }
  | { state: "failed"; error: ChimeError };
