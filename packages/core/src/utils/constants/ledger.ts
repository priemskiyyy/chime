/**
 * How many native occurrences the ledger remembers to recognize a repeat.
 */
export const OCCURRENCE_CAPACITY = 1_024;

/**
 * How close two sightings of one occurrence must be to be correlated, in
 * milliseconds.
 */
export const OCCURRENCE_CORRELATION_WINDOW = 2_000;

/**
 * How long a native occurrence id is trusted as unique, in milliseconds: one
 * day.
 */
export const OCCURRENCE_RETENTION = 86_400_000;
