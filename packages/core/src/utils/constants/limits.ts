import type { ProtocolLimits } from "src/types/ProtocolLimits";

/**
 * Default bounds for one encoded envelope.
 */
export const PROTOCOL_LIMITS: ProtocolLimits = Object.freeze({
  bytes: 4_096,
  depth: 20,
  entries: 1_024,
  identifier: 256,
});

/**
 * The longest `namespace` a Chime accepts, in characters.
 */
export const MAX_NAMESPACE_LENGTH = 256;

/**
 * How many interactions the queue holds. A full queue refuses the next with
 * `QUEUE_OVERFLOW`.
 */
export const INTERACTION_CAPACITY = 32;

/**
 * How long a queued interaction stays valid, in milliseconds counted from
 * `captured.at`: one day.
 */
export const INTERACTION_AGE = 86_400_000;

/**
 * The largest `diagnostics.history` a Chime accepts.
 */
export const MAX_DIAGNOSTICS_HISTORY = 10_000;

/**
 * The longest delay `setTimeout` keeps: past 2^31 - 1 milliseconds it fires
 * at once.
 */
export const MAX_TIMER_DELAY = 2_147_483_647;

/**
 * The longest a background handler or its presentation may run, in
 * milliseconds.
 */
export const MAX_BACKGROUND_TIMEOUT = 10_000;

/**
 * The longest native reference id Chime decodes, in characters.
 */
export const MAX_REFERENCE_LENGTH = 4_096;

/**
 * The longest a command waits for the permission read that gates it, in
 * milliseconds; a read still silent then counts as a failed one, never a
 * denial.
 */
export const PERMISSION_GATE_TIMEOUT = 3_000;
