import type { ConsumerOptions } from "src/types/ConsumerOptions";

/**
 * Owns the one consumer registration, never the native runtime.
 *
 * @example
 * ```ts
 * const registration = chime.interactions.consume(handler, { ready: false });
 *
 * registration.update({ ready: true, scope: "session-1" });
 * ```
 */
export type ConsumerRegistration = {
  /**
   * Replaces the readiness and scope of the live registration. Setting the
   * same values changes nothing.
   */
  update: (options: ConsumerOptions) => void;
  /**
   * Releases the consumer slot and abandons a running attempt as `uncertain`.
   * Calling it again does nothing.
   */
  dispose: () => void;
};
