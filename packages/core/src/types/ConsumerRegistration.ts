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
   * same values changes nothing, and leaving a `scope` drops its
   * interactions.
   */
  update: (options: ConsumerOptions) => void;
  /**
   * Releases the consumer slot and abandons a running attempt as `uncertain`.
   * It names nobody else, so the scope and its interactions stay until a
   * consumer names another one. Calling it again does nothing.
   */
  dispose: () => void;
};
