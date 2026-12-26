import type { AdapterConnection } from "src/types/AdapterConnection";
import type { AdapterContext } from "src/types/AdapterContext";
import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import type { PushEndpoint } from "src/types/PushEndpoint";

/**
 * A cold adapter over the application's borrowed SDK.
 *
 * @example
 * ```ts
 * const adapter = expo({ sdk: Notifications, platform: "ios", push: { service: "native" } });
 * ```
 */
export type NotificationAdapter<
  TNative = object,
  TEndpoint extends PushEndpoint = PushEndpoint,
  TEvent = object,
> = {
  descriptor: AdapterDescriptor;
  native: TNative;
  acquire: (
    context: AdapterContext<TEndpoint, TEvent>,
  ) => AdapterConnection<TEndpoint, TEvent>;
};
