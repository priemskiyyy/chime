import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { AdapterConnection } from "src/types/AdapterConnection";
import type { AdapterSink } from "src/types/AdapterSink";
import type { EndpointOf } from "src/types/EndpointOf";
import type { NativeEventOf } from "src/types/NativeEventOf";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NativeDefinitions } from "src/types/NativeDefinitions";
import { Lifetime } from "src/utils/common/Lifetime";
import { observeNative } from "src/utils/internal/adapters/observeNative";
import { startBackground } from "src/utils/internal/adapters/startBackground";
import { reserveResources } from "src/utils/internal/ownership/reserveResources";

export class ConnectionOwner<TAdapter extends NotificationAdapter> {
  #connection: AdapterConnection | null = null;
  #lifetime: Lifetime | null = null;
  #options;

  constructor(options: {
    adapter: TAdapter;
    namespace: string;
    definitions: NativeDefinitions;
    now: () => number;
    sink: () => AdapterSink;
    onNativeError: ((error: unknown, operation: string) => void) | null;
    report: (code: DiagnosticCode) => void;
  }) {
    this.#options = options;
  }

  get opened() {
    return this.#lifetime !== null;
  }

  open = () => {
    if (this.#lifetime !== null) {
      return;
    }

    const { adapter } = this.#options;

    const lifetime = new Lifetime(() =>
      this.#options.report("adapter.cleanup-failed"),
    );

    this.#lifetime = lifetime;

    try {
      lifetime.add(reserveResources(adapter.descriptor.resources));

      const connection = adapter.acquire({
        namespace: this.#options.namespace,
        owner: adapter.descriptor.id,
        definitions: this.#options.definitions,
        now: this.#options.now,
        sink: this.#options.sink(),
        active: () => lifetime.active,
        cleanup: (cleanup) => {
          lifetime.add(cleanup);
        },
      });

      connection.ready.catch((error: unknown) => {
        this.#options.report("adapter.ready-failed");
        this.#options.onNativeError?.(error, "start");
      });

      if (lifetime.active) {
        this.#connection = this.#observe(connection);
      }
    } catch (error) {
      this.close();
      this.#options.onNativeError?.(error, "start");

      throw error;
    }
  };

  ready = () => this.#connection?.ready ?? Promise.resolve();

  #observe(connection: AdapterConnection) {
    const { onNativeError } = this.#options;

    if (onNativeError === null) {
      return connection;
    }

    return {
      ...connection,
      ports: observeNative(connection.ports, onNativeError),
    };
  }

  background = () => {
    const connection = this.#connection;

    if (
      connection === null ||
      !this.#lifetime?.active ||
      !this.#options.adapter.descriptor.operations.includes("background")
    ) {
      return Promise.resolve();
    }

    return startBackground(connection).catch((error: unknown) => {
      this.#options.onNativeError?.(error, "background");

      throw error;
    });
  };

  // Restores the adapter's endpoint and event types on the stored connection, which is held loosely and only for the adapter that made it.
  connection():
    | AdapterConnection<EndpointOf<TAdapter>, NativeEventOf<TAdapter>>
    | undefined;
  connection(): AdapterConnection | undefined {
    return this.#connection ?? undefined;
  }

  close = () => {
    const lifetime = this.#lifetime;

    this.#lifetime = null;
    this.#connection = null;
    lifetime?.dispose();
  };
}
