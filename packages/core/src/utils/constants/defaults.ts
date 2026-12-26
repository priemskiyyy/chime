/**
 * The namespace a Chime uses when `namespace` is omitted. It scopes the
 * native references the runtime mints.
 */
export const DEFAULT_NAMESPACE = "default";

/**
 * How long one consumer attempt may run by default, in milliseconds.
 */
export const DEFAULT_INTERACTION_TIMEOUT = 30_000;

/**
 * How many diagnostic entries are kept when `diagnostics.history` is
 * omitted: none.
 */
export const DEFAULT_DIAGNOSTICS_HISTORY = 0;

/**
 * How long a caller waits for one native operation by default, in
 * milliseconds.
 */
export const DEFAULT_OPERATION_TIMEOUT = 10_000;
