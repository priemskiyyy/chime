import type { NativePorts } from "src/types/NativePorts";
import type { OperationOptions } from "src/types/OperationOptions";
import type { PermissionOptions } from "src/types/PermissionOptions";
import type { PermissionSnapshot } from "src/types/PermissionSnapshot";
import type { PermissionState } from "src/types/PermissionState";
import { ChimeError } from "src/utils/ChimeError";
import { Fence } from "src/utils/common/Fence";
import { flight } from "src/utils/common/flight";
import { ValueStore } from "src/utils/common/ValueStore";
import { waitFor } from "src/utils/common/waitFor";
import {
  MAX_TIMER_DELAY,
  PERMISSION_GATE_TIMEOUT,
} from "src/utils/constants/limits";

const isUnchanged = (current: PermissionState, next: PermissionState) =>
  current.authorization === next.authorization &&
  current.canAsk === next.canAsk &&
  current.settings.alert === next.settings.alert &&
  current.settings.sound === next.settings.sound &&
  current.settings.badge === next.settings.badge;

type Reading = { controller: AbortController; isAsked: boolean };

export class PermissionStore {
  #store;
  #options;
  #fence = new Fence<PermissionState>((state) => this.#commit(state));
  #flights = new Map<"read" | "request", Promise<PermissionSnapshot>>();
  #reading: Reading | null = null;
  #requestKey = "";
  #commits = 0;

  constructor(options: {
    supported: boolean;
    port: () => NativePorts["permissions"];
    guard: () => ChimeError | null;
    started: () => Promise<ChimeError | null> | null;
    now: () => number;
    signal: AbortSignal;
    report: () => void;
  }) {
    this.#options = options;
    this.#store = new ValueStore<PermissionSnapshot>(
      Object.freeze({
        status: options.supported ? "uninitialized" : "unsupported",
        authorization: "unknown",
        canAsk: "unknown",
        settings: Object.freeze({
          alert: "unknown",
          sound: "unknown",
          badge: "unknown",
        }),
        checked: null,
        refreshing: false,
        error: null,
      }),
      options.report,
    );
  }

  get = () => this.#store.get();
  commits = () => this.#commits;
  subscribe = (listener: () => void) => this.#store.subscribe(listener);

  refresh = (): Promise<PermissionSnapshot> =>
    this.#refresh(this.#options.guard, { quiet: false, anew: false });

  // Somebody may have been in the system settings since an open read was asked, so that one is not joined.
  reread = (): Promise<PermissionSnapshot> =>
    this.#refresh(this.#options.guard, { quiet: false, anew: true });

  readDenied = async (
    guard: () => ChimeError | null,
    baseline: number,
  ): Promise<boolean> => {
    if (!this.#options.supported) {
      return false;
    }

    const read = await waitFor(
      () => this.#refresh(guard, { quiet: true, anew: false }),
      { timeout: PERMISSION_GATE_TIMEOUT },
      "permissions.refresh",
      "not-started",
    );

    if (read.status === "failed") {
      return false;
    }

    // Another read or a prompt can have answered since `#refresh` resolved, so what counts is the snapshot of now.
    const { status, authorization } = this.get();

    // `#refresh` resolves the current snapshot even when its own read was dropped, and
    // that may be an older denial. A commit past `baseline` proves a read finished after
    // the command was issued.
    return (
      status === "ready" &&
      authorization === "denied" &&
      this.#commits > baseline &&
      !this.#flights.has("request")
    );
  };

  request = (
    options: Partial<PermissionOptions> = {},
  ): Promise<PermissionSnapshot> => {
    const effective: PermissionOptions = {
      alert: true,
      sound: true,
      badge: true,
      provisional: false,
      ...options,
    };

    const key = JSON.stringify(effective);
    const failure = this.#options.guard();

    if (failure !== null) {
      return Promise.resolve(this.#failure(failure));
    }

    const pending = this.#flights.get("request");

    if (pending !== undefined) {
      if (this.#requestKey === key) {
        return pending;
      }

      return Promise.resolve(
        this.#failure(
          new ChimeError({
            code: "PERMISSION_REQUEST_CONFLICT",
            operation: "permissions.request",
          }),
        ),
      );
    }

    this.#requestKey = key;
    this.#reading?.controller.abort();
    this.#flights.delete("read");

    return flight(this.#flights, "request", () =>
      this.#run(
        "permissions.request",
        this.#options.guard,
        ({ request }) => {
          if (request === undefined) {
            return undefined;
          }

          return () => request(effective);
        },
        { timeout: MAX_TIMER_DELAY },
        false,
      ),
    );
  };

  close = () => {
    this.#fence.supersede();
    this.#store.close();
  };

  #refresh(
    guard: () => ChimeError | null,
    { quiet, anew }: { quiet: boolean; anew: boolean },
  ): Promise<PermissionSnapshot> {
    const failure = guard();

    if (failure !== null) {
      return Promise.resolve(this.#failure(failure));
    }

    if (this.#flights.has("request")) {
      return Promise.resolve(this.get());
    }

    const pending = this.#flights.get("read");
    const older = this.#reading;

    if (pending !== undefined && (!anew || older?.isAsked !== true)) {
      if (!quiet) {
        this.#show();
      }

      return pending;
    }

    const controller = new AbortController();
    const reading: Reading = { controller, isAsked: false };

    this.#reading = reading;

    return flight(this.#flights, "read", () =>
      this.#run(
        "permissions.refresh",
        guard,
        ({ read }) => {
          if (read === undefined) {
            return undefined;
          }

          return () => {
            reading.isAsked = true;
            older?.controller.abort();

            return read();
          };
        },
        { signal: controller.signal },
        quiet,
      ),
    );
  }

  async #run(
    operation: "permissions.refresh" | "permissions.request",
    guard: () => ChimeError | null,
    pick: (
      port: NonNullable<NativePorts["permissions"]>,
    ) => (() => Promise<PermissionState>) | undefined,
    wait: OperationOptions,
    quiet: boolean,
  ): Promise<PermissionSnapshot> {
    const waiting = this.#options.started();
    const failure = (waiting === null ? null : await waiting) ?? guard();
    const port = this.#options.port();
    const read = port === undefined ? undefined : pick(port);

    if (failure !== null || read === undefined) {
      return this.#failure(
        failure ?? new ChimeError({ code: "UNSUPPORTED_OPERATION", operation }),
      );
    }

    const generation = this.#fence.begin();

    if (!quiet) {
      this.#show();

      if (!this.#fence.current(generation)) {
        return this.get();
      }
    }

    const result = await waitFor(
      () =>
        read().then((state) => {
          this.#fence.succeed(generation, state);
        }),
      wait,
      "permissions",
      "unknown",
      this.#options.signal,
    );

    if (result.status === "failed" && this.#fence.fail(generation)) {
      this.#store.set(this.#failure(result.error));
    }

    // Whoever waited for a read that a newer one has replaced gets the answer of that one.
    if (wait.signal?.aborted === true) {
      return this.#flights.get("read") ?? this.get();
    }

    return this.get();
  }

  #show() {
    if (!this.get().refreshing) {
      this.#store.set(Object.freeze({ ...this.get(), refreshing: true }));
    }
  }

  #commit(state: PermissionState) {
    const current = this.get();

    this.#commits += 1;

    if (
      current.status === "ready" &&
      !current.refreshing &&
      isUnchanged(current, state)
    ) {
      return;
    }

    this.#store.set(
      Object.freeze({
        ...state,
        settings: Object.freeze({ ...state.settings }),
        status: "ready",
        refreshing: false,
        checked: Object.freeze({ at: this.#options.now() }),
        error: null,
      }),
    );
  }

  #failure(error: ChimeError): PermissionSnapshot {
    return Object.freeze({
      ...this.get(),
      status: error.code === "UNSUPPORTED_OPERATION" ? "unsupported" : "error",
      refreshing: false,
      error,
    });
  }
}
