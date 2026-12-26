import type { AdapterConnection } from "src/types/AdapterConnection";
import type { CombineOptions } from "src/types/CombineOptions";
import type { EndpointOf } from "src/types/EndpointOf";
import type { NativeEventOf } from "src/types/NativeEventOf";
import type { NativePorts } from "src/types/NativePorts";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { PushEndpoint } from "src/types/PushEndpoint";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { getCombinedDescriptor } from "src/utils/internal/adapters/getCombinedDescriptor";
import { getOperationOwner } from "src/utils/internal/adapters/getOperationOwner";
import { startBackground } from "src/utils/internal/adapters/startBackground";
import { validateCombination } from "src/utils/internal/adapters/validateCombination";
import { noop } from "src/utils/common/noop";

/**
 * Pairs a push transport with a local presenter as one adapter. The transport
 * owns registration, the presenter owns display, interactions and actions, and
 * `chime.native` carries both SDK handles.
 *
 * @example
 * ```ts
 * const adapter = combine({
 *   transport: firebase({ sdk, messaging, platform: "ios" }),
 *   presenter: notifee({ sdk: notifeeSdk, platform: "ios" }),
 * });
 * ```
 */
export function combine<
  TTransport extends NotificationAdapter,
  TPresenter extends NotificationAdapter,
>(
  options: CombineOptions<TTransport, TPresenter>,
): NotificationAdapter<
  { transport: TTransport["native"]; presenter: TPresenter["native"] },
  EndpointOf<TTransport>,
  NativeEventOf<TTransport | TPresenter>
>;

// Restores the transport's endpoint type, each child's native type and the union of their event types, which the loose signature erases.
export function combine(
  options: CombineOptions<NotificationAdapter, NotificationAdapter>,
): NotificationAdapter<{ transport: object; presenter: object }> {
  validateCombination(options);

  const { transport, presenter } = options;
  const descriptor = getCombinedDescriptor(options);

  return createNotificationAdapter<
    { transport: object; presenter: object },
    PushEndpoint,
    object
  >({
    native: { transport: transport.native, presenter: presenter.native },
    descriptor,
    acquire: (context) => {
      const transportConnection = transport.acquire({
        ...context,
        // The presenter owns interactions and actions, so the transport's copies are
        // dropped instead of delivered twice.
        sink: {
          ...context.sink,
          interaction: noop,
          background: (event) => {
            if ("kind" in event) {
              return Promise.resolve();
            }

            return context.sink.background(event);
          },
        },
      });

      // A presenter that fails to attach drops this promise, and its later rejection must not escape.
      transportConnection.ready.catch(noop);

      // The transport may reenter and end this acquisition while it attaches, and the
      // presenter must not attach to an ended one.
      if (!context.active()) {
        return { ports: {}, ready: transportConnection.ready };
      }

      const presenterConnection = presenter.acquire({
        ...context,
        sink: { ...context.sink, registration: noop },
      });

      const connections = new Map<NotificationAdapter, AdapterConnection>([
        [transport, transportConnection],
        [presenter, presenterConnection],
      ]);

      const permissionOwner = getOperationOwner("permission.read", options);

      const permissions =
        permissionOwner === null
          ? undefined
          : connections.get(permissionOwner)?.ports.permissions;

      const { push } = transportConnection.ports;

      const { initial, display, schedule, displayed, scheduled, badge } =
        presenterConnection.ports;

      const ports: NativePorts = {
        ...(permissions === undefined ? {} : { permissions }),
        ...(push === undefined ? {} : { push }),
        ...(initial === undefined ? {} : { initial }),
        ...(display === undefined ? {} : { display }),
        ...(schedule === undefined ? {} : { schedule }),
        ...(displayed === undefined ? {} : { displayed }),
        ...(scheduled === undefined ? {} : { scheduled }),
        ...(badge === undefined ? {} : { badge }),
      };

      const ready = Promise.all([
        transportConnection.ready,
        presenterConnection.ready,
      ]).then(noop);

      if (!descriptor.operations.includes("background")) {
        return { ports, ready };
      }

      return {
        ports,
        ready,
        background: () => {
          const pending: Array<Promise<void>> = [];

          for (const adapter of [transport, presenter]) {
            const connection = connections.get(adapter);

            if (
              !context.active() ||
              connection === undefined ||
              !adapter.descriptor.operations.includes("background")
            ) {
              continue;
            }

            pending.push(startBackground(connection));
          }

          return Promise.all(pending).then(noop);
        },
      };
    },
  });
}
