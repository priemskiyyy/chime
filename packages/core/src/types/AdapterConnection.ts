import type { NativePorts } from "src/types/NativePorts";
import type { PushEndpoint } from "src/types/PushEndpoint";

/**
 * What `acquire` returns: the `ports` that answer operations, a `ready`
 * promise for setup that takes time, and, for an adapter that declares
 * `background`, the function that installs the SDK's headless callback.
 *
 * @example
 * ```ts
 * const ready = connection.ready;
 * ```
 */
export type AdapterConnection<
  TEndpoint extends PushEndpoint = PushEndpoint,
  TNative = object,
> = {
  /**
   * One function or group per operation the descriptor declares. A port the
   * adapter does not implement is absent, never a stub.
   */
  ports: NativePorts<TEndpoint, TNative>;
  /**
   * Settles when setup is done, such as creating a channel. A rejection fails
   * the start.
   */
  ready: Promise<void>;
  /**
   * Installs the SDK's headless callback. Required exactly when the
   * descriptor declares `background`, and called when the application
   * registers its background handler.
   */
  background?: () => Promise<void>;
};
