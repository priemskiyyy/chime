import type { NativePorts } from "src/types/NativePorts";
import type { PushEndpoint } from "src/types/PushEndpoint";
import type { PushSnapshot } from "src/types/PushSnapshot";
import type { RegistrationState } from "src/types/RegistrationState";
import { ChimeError } from "src/utils/ChimeError";
import { Fence } from "src/utils/common/Fence";
import { flight } from "src/utils/common/flight";
import { ValueStore } from "src/utils/common/ValueStore";
import { waitFor } from "src/utils/common/waitFor";

const getEndpointKey = (endpoint: PushEndpoint) =>
  JSON.stringify([endpoint.provider, endpoint.kind, endpoint.value]);

export class RegistrationStore<TEndpoint extends PushEndpoint> {
  #store;
  #options;
  #fence = new Fence<RegistrationState<TEndpoint>>((state) =>
    this.#commit(state),
  );
  #last: PushSnapshot<TEndpoint> | null = null;
  #flights = new Map<
    "register" | "refresh",
    Promise<PushSnapshot<TEndpoint>>
  >();

  constructor(options: {
    supported: boolean;
    port: () => NativePorts<TEndpoint>["push"];
    guard: () => ChimeError | null;
    started: () => Promise<ChimeError | null> | null;
    now: () => number;
    signal: AbortSignal;
    changed: (snapshot: PushSnapshot<TEndpoint>) => void;
    report: () => void;
  }) {
    this.#options = options;

    const endpoints: TEndpoint[] = [];

    Object.freeze(endpoints);
    this.#store = new ValueStore<PushSnapshot<TEndpoint>>(
      Object.freeze({
        status: options.supported ? "uninitialized" : "unsupported",
        endpoints,
        freshness: "unknown",
        subscription: "unknown",
        checked: null,
        refreshing: false,
        error: null,
      }),
      options.report,
    );
  }

  get = () => this.#store.get();
  subscribe = (listener: () => void) => this.#store.subscribe(listener);
  register = () => this.#start("register");
  refresh = () => this.#start("refresh");

  update = (state: RegistrationState<TEndpoint>) => {
    this.#fence.supersede();
    this.#commit(state);
  };

  close = () => {
    this.#fence.supersede();
    this.#store.close();
  };

  #start(operation: "register" | "refresh"): Promise<PushSnapshot<TEndpoint>> {
    const failure = this.#options.guard();

    if (failure !== null) {
      return Promise.resolve(this.#failure(failure));
    }

    const pending = this.#flights.get(operation);

    if (pending !== undefined) {
      return pending;
    }

    return flight(this.#flights, operation, () => this.#run(operation));
  }

  async #run(
    operation: "register" | "refresh",
  ): Promise<PushSnapshot<TEndpoint>> {
    const waiting = this.#options.started();

    const failure =
      (waiting === null ? null : await waiting) ?? this.#options.guard();

    const port = this.#options.port();

    if (failure !== null || port === undefined) {
      return this.#failure(
        failure ??
          new ChimeError({
            code: "UNSUPPORTED_OPERATION",
            operation: `push.${operation}`,
          }),
      );
    }

    const generation = this.#fence.begin();

    this.#store.set(Object.freeze({ ...this.get(), refreshing: true }));

    if (!this.#fence.current(generation)) {
      return this.get();
    }

    const result = await waitFor(
      () =>
        port[operation]().then((state) => {
          this.#fence.succeed(generation, state);
        }),
      {},
      `push.${operation}`,
      "unknown",
      this.#options.signal,
    );

    if (result.status === "failed" && this.#fence.fail(generation)) {
      this.#store.set(this.#failure(result.error));
    }

    return this.get();
  }

  #commit(state: RegistrationState<TEndpoint>) {
    const previous = this.#last;

    const endpoints = state.endpoints.map((endpoint) =>
      Object.freeze({ ...endpoint }),
    );

    Object.freeze(endpoints);

    const snapshot: PushSnapshot<TEndpoint> = Object.freeze({
      ...state,
      endpoints,
      status: "ready",
      checked: Object.freeze({ at: this.#options.now() }),
      refreshing: false,
      error: null,
    });

    this.#last = snapshot;
    this.#store.set(snapshot);

    const known = previous?.endpoints.map(getEndpointKey).sort() ?? [];
    const next = endpoints.map(getEndpointKey).sort();

    if (
      previous === null ||
      previous.freshness !== state.freshness ||
      previous.subscription !== state.subscription ||
      known.length !== next.length ||
      known.some((key, index) => key !== next[index])
    ) {
      this.#options.changed(snapshot);
    }
  }

  #failure(error: ChimeError): PushSnapshot<TEndpoint> {
    return Object.freeze({
      ...this.get(),
      status: error.code === "UNSUPPORTED_OPERATION" ? "unsupported" : "error",
      freshness: "stale",
      refreshing: false,
      error,
    });
  }
}
