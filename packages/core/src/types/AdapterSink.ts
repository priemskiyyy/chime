import type { ChimeError } from "src/utils/ChimeError";
import type { ForegroundResolution } from "src/types/ForegroundResolution";
import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NativeObservation } from "src/types/NativeObservation";
import type { PushEndpoint } from "src/types/PushEndpoint";
import type { RegistrationState } from "src/types/RegistrationState";

/**
 * How an adapter reports what the SDK observed. A call after the Chime
 * released the acquisition, on dispose or a failed start, is dropped.
 * `foreground` answers synchronously what to do with the original
 * notification, and an adapter that cannot act on the answer ignores it.
 * `background` returns a promise that settles when the application's
 * background handler is done.
 *
 * @example
 * ```ts
 * sink.registration({
 *   endpoints: [],
 *   freshness: "stale",
 *   subscription: "unknown",
 * });
 * ```
 */
export type AdapterSink<
  TEndpoint extends PushEndpoint = PushEndpoint,
  TNative = object,
> = {
  /**
   * A press, action or dismissal in the visible application, including the
   * press that launched it.
   */
  interaction: (event: NativeInteraction<TNative>) => void;
  /**
   * A message arrived in the application process. Apply the answer to the
   * original notification.
   */
  foreground: (event: NativeObservation<TNative>) => ForegroundResolution;
  /**
   * A callback the SDK delivered headless. Return the promise, so the SDK can
   * wait for the handler.
   */
  background: (
    event: NativeObservation<TNative> | NativeInteraction<TNative>,
  ) => Promise<void>;
  /**
   * A token rotated or the subscription changed.
   */
  registration: (state: RegistrationState<TEndpoint>) => void;
  /**
   * Something failed outside a call, such as a listener that threw.
   */
  error: (error: ChimeError) => void;
};
