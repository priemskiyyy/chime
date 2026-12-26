/**
 * Bounds how long a caller waits for one operation. Cancelling or timing out
 * ends the wait, never the native call: the work may still take effect, which
 * is why a submission then resolves as `unknown` and not as `failed`. A
 * `timeout` that is not a number of milliseconds from 0 up rejects the call
 * with `INVALID_CONFIGURATION`.
 *
 * @example
 * ```ts
 * const controller = new AbortController();
 * const result = await chime.display(request, {
 *   signal: controller.signal,
 *   timeout: 5_000,
 * });
 * ```
 */
export type OperationOptions = {
  /**
   * Abandons the wait when aborted. The call resolves with a `CANCELLED`
   * error; it does not roll back anything the SDK already accepted.
   */
  signal?: AbortSignal;
  /**
   * How long to wait, in milliseconds from the call, including time queued
   * behind an earlier call for the same notification. Defaults to 10 000, and
   * anything above 2 147 483 647 waits that long. On expiry the call
   * resolves with a `TIMEOUT` error.
   */
  timeout?: number;
};
