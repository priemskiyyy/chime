import type { AdapterOptions } from "src/types/AdapterOptions";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { PushEndpoint } from "src/types/PushEndpoint";

/**
 * Builds an adapter from the application's SDK, a descriptor of what it
 * implements and an `acquire` function that installs the SDK's listeners. The
 * adapter stays cold until a Chime starts it, and it drops a callback the SDK
 * delivers after the Chime released the acquisition, on dispose or a failed
 * start, before the callback reaches the core.
 *
 * @example
 * ```ts
 * const adapter = createNotificationAdapter({ native: sdk, descriptor, acquire });
 * ```
 */
export const createNotificationAdapter = <
  TNative = object,
  TEndpoint extends PushEndpoint = PushEndpoint,
  TEvent = object,
>(
  options: AdapterOptions<TNative, TEndpoint, TEvent>,
): NotificationAdapter<TNative, TEndpoint, TEvent> => {
  const descriptor = {
    ...options.descriptor,
    operations: [...options.descriptor.operations],
    resources: options.descriptor.resources.map((resource) =>
      Object.freeze({ ...resource }),
    ),
    actions: Object.freeze({ ...options.descriptor.actions }),
  };

  Object.freeze(descriptor.operations);
  Object.freeze(descriptor.resources);

  return {
    native: options.native,
    descriptor: Object.freeze(descriptor),
    acquire: (context) => {
      const { sink, active } = context;

      return options.acquire({
        ...context,
        sink: {
          interaction: (event) => {
            if (active()) {
              sink.interaction(event);
            }
          },
          foreground: (event) => {
            if (!active()) {
              return "suppress-original";
            }

            return sink.foreground(event);
          },
          background: async (event) => {
            if (!active()) {
              return;
            }

            return sink.background(event);
          },
          registration: (state) => {
            if (active()) {
              sink.registration(state);
            }
          },
          error: (error) => {
            if (active()) {
              sink.error(error);
            }
          },
        },
      });
    },
  };
};
