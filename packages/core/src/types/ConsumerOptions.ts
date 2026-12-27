/**
 * What the application tells the queue about itself: whether it can act on an
 * interaction now, and which session it is acting for. It is not
 * authentication. It is the second argument of `consume` and the argument of
 * `registration.update`.
 *
 * @example
 * ```ts
 * const options: ConsumerOptions = { ready: true, scope: "user-2" };
 * ```
 */
export type ConsumerOptions = {
  /**
   * False holds the queue back, for example before navigation is mounted.
   * Turning it off abandons a running attempt as `uncertain`.
   */
  ready: boolean;
  /**
   * A key that fences the session, such as the signed-in user's id. Omit it,
   * or pass `null`, for none. Changing it abandons a running attempt, and
   * leaving a key drops every interaction that arrived under it, so nothing
   * of one person reaches the next. What arrived under `null` stays. While a
   * session only loads, keep the key and turn `ready` off.
   */
  scope?: string | null;
};
