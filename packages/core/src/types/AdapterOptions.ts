import type { AdapterConnection } from "src/types/AdapterConnection";
import type { AdapterContext } from "src/types/AdapterContext";
import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import type { PushEndpoint } from "src/types/PushEndpoint";

/**
 * What `createNotificationAdapter` takes: the SDK, a descriptor of what the
 * adapter implements, and `acquire`, which installs the SDK's listeners.
 *
 * @example
 * ```ts
 * const options = { native: sdk, descriptor, acquire };
 * ```
 */
export type AdapterOptions<TNative, TEndpoint extends PushEndpoint, TEvent> = {
  /**
   * The application's own SDK object. It is what `chime.native` hands back
   * once the Chime has started.
   */
  native: TNative;
  /**
   * What the adapter implements, known before any SDK call.
   */
  descriptor: AdapterDescriptor;
  /**
   * Runs when the Chime starts or registers a background handler. It
   * installs the SDK's listeners synchronously and returns the connection,
   * and its slow setup goes in the connection's `ready`.
   */
  acquire: (
    context: AdapterContext<TEndpoint, TEvent>,
  ) => AdapterConnection<TEndpoint, TEvent>;
};
