import type { AdapterSink } from "src/types/AdapterSink";
import type { NativeDefinitions } from "src/types/NativeDefinitions";
import type { PushEndpoint } from "src/types/PushEndpoint";

/**
 * What Chime hands `acquire`: the Chime's namespace and clock, the sink to
 * report what the SDK observed, and the hooks that tie the adapter's
 * listeners to the Chime's lifetime.
 *
 * @example
 * ```ts
 * context.cleanup(() => {
 *   subscription.remove();
 * });
 * ```
 */
export type AdapterContext<
  TEndpoint extends PushEndpoint = PushEndpoint,
  TNative = object,
> = {
  /**
   * The Chime's namespace. Pass it to `decodeNotificationRef` to recognize
   * the references this Chime minted.
   */
  namespace: string;
  /**
   * The id that references are minted and decoded under: the adapter's own
   * `descriptor.id`, or the joined id inside `combine`.
   */
  owner: string;
  /**
   * Where the adapter reports what the SDK observed.
   */
  sink: AdapterSink<TEndpoint, TNative>;
  /**
   * The Chime's clock in epoch milliseconds. An adapter reads time here and
   * never from `Date.now()`, so a test that sets the clock moves it too.
   */
  now: () => number;
  /**
   * The prepared native metadata for the schema: each notification type's
   * actions and its iOS category. Register categories and buttons from it.
   */
  definitions: NativeDefinitions;
  /**
   * Registers a function that undoes what the adapter just installed, such as
   * removing a listener. Cleanups run in reverse order when the Chime
   * releases the acquisition, on dispose or a failed start, and one that
   * throws is contained.
   */
  cleanup: (dispose: () => void) => void;
  /**
   * Whether this acquisition is still live: `false` once the Chime released
   * it, on dispose or a failed start. Check it after an `await` and after
   * anything that can call back into the application.
   */
  active: () => boolean;
};
