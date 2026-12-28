import type { BadgeResult } from "src/types/BadgeResult";
import type { BadgeSnapshot } from "src/types/BadgeSnapshot";
import type { Failure } from "src/types/Failure";
import type { LaneOutcome } from "src/types/internal/LaneOutcome";
import type { NativePorts } from "src/types/NativePorts";
import type { NativeResult } from "src/types/NativeResult";
import type { OperationOptions } from "src/types/OperationOptions";
import { ChimeError } from "src/utils/ChimeError";
import { Fence } from "src/utils/common/Fence";
import { noop } from "src/utils/common/noop";
import { ValueStore } from "src/utils/common/ValueStore";
import { getUnsupported } from "src/utils/internal/operations/getUnsupported";
import { Lane } from "src/utils/internal/operations/Lane";
import { readOperationOptions } from "src/utils/internal/options/readOperationOptions";

type UnknownWrite = {
  write: { generation: number; count: number };
  after: number;
  before: BadgeSnapshot;
  marker: BadgeSnapshot;
  settle: () => void;
};

export class BadgeStore {
  #options;
  #store;
  #lane;
  #fence = new Fence<{ count: number; generation: number }>((read) =>
    this.#commit(read),
  );
  #begun = 0;
  #reading = 0;
  #unknown: UnknownWrite | null = null;

  constructor(options: {
    supported: boolean;
    port: () => NativePorts["badge"];
    read: (
      operation: "badge.read",
      read: () => Promise<number> | undefined,
    ) => Promise<{ status: "ready"; value: number } | Failure>;
    guard: () => ChimeError | null;
    started: () => Promise<ChimeError | null> | null;
    now: () => number;
    signal: AbortSignal;
    report: () => void;
  }) {
    this.#options = options;
    this.#store = new ValueStore<BadgeSnapshot>(
      Object.freeze({
        status: options.supported ? "uninitialized" : "unsupported",
        value: null,
        checked: null,
        refreshing: false,
        error: null,
      }),
      options.report,
    );
    this.#lane = new Lane({
      now: options.now,
      signal: options.signal,
      onIdle: noop,
    });
  }

  get = () => this.#store.get();
  subscribe = (listener: () => void) => this.#store.subscribe(listener);

  refresh = async (): Promise<BadgeResult> => {
    let generation = 0;

    const result = await this.#options.read("badge.read", () => {
      const port = this.#options.port();

      if (port === undefined) {
        return undefined;
      }

      generation = this.#begin();
      this.#reading += 1;

      if (!this.get().refreshing) {
        this.#store.set(Object.freeze({ ...this.get(), refreshing: true }));
      }

      // A subscriber may have disposed the Chime, and nothing reaches the SDK after that.
      if (this.#options.signal.aborted) {
        throw new ChimeError({ code: "DISPOSED", operation: "badge.read" });
      }

      return port.read();
    });

    // No generation was taken, so the read never reached the SDK: nothing to settle.
    if (generation === 0) {
      return result;
    }

    this.#reading -= 1;

    if (result.status === "failed") {
      if (this.#fence.fail(generation)) {
        this.#store.set(
          Object.freeze({
            ...this.get(),
            status: "error",
            refreshing: this.#reading > 0,
            error: result.error,
          }),
        );
      }

      this.#settleRefreshing();

      return result;
    }

    this.#fence.succeed(generation, { count: result.value, generation });
    this.#settleRefreshing();

    return this.#answer(result);
  };

  set = (
    count: number,
    options: OperationOptions = {},
  ): Promise<BadgeResult> => {
    const read = readOperationOptions(options, "badge.set");

    if (read instanceof ChimeError) {
      return Promise.reject(read);
    }

    if (!Number.isSafeInteger(count) || count < 0) {
      return Promise.resolve({
        status: "failed",
        error: new ChimeError({
          code: "INVALID_PAYLOAD",
          operation: "badge.set",
        }),
      });
    }

    const write = { generation: 0, count };

    return this.#lane
      .run({
        operation: "badge.set",
        options: read,
        guard: this.#options.guard,
        startup: this.#options.started,
        call: () => {
          const port = this.#options.port();

          if (port === undefined) {
            return getUnsupported("badge.set");
          }

          write.generation = this.#begin();

          return port.set(count);
        },
        onUnknown: (settle) => this.#mark(write, settle),
        onLate: (late) => this.#reconcile(late),
      })
      .then((outcome) => this.#describe(outcome, write));
  };

  close = () => {
    this.#fence.supersede();
    this.#store.close();
  };

  #begin() {
    this.#begun = this.#fence.begin();

    return this.#begun;
  }

  #settleRefreshing() {
    if (this.#reading === 0 && this.get().refreshing) {
      this.#store.set(Object.freeze({ ...this.get(), refreshing: false }));
    }
  }

  #mark(write: UnknownWrite["write"], settle: UnknownWrite["settle"]) {
    const before = this.get();

    const marker: BadgeSnapshot = Object.freeze({
      ...before,
      status: "error",
      refreshing: this.#reading > 0,
      error: new ChimeError({
        code: "OUTCOME_UNKNOWN",
        operation: "badge.set",
        outcome: "unknown",
      }),
    });

    // Kept before it is told: a subscriber may read the count at once, and that read settles this write.
    this.#unknown = { write, after: this.#begun, before, marker, settle };
    this.#store.set(marker);
  }

  #reconcile(late: NativeResult<undefined>) {
    const unknown = this.#unknown;

    if (unknown === null) {
      return;
    }

    this.#unknown = null;

    if (late.status === "accepted") {
      this.#fence.supersede();
      this.#publish(unknown.write.count);

      return;
    }

    this.#fence.fail(unknown.write.generation);

    // Still the very snapshot `#mark` published: no read or write has replaced it since.
    if (this.get() === unknown.marker) {
      this.#store.set(
        Object.freeze({
          ...unknown.before,
          refreshing: this.#reading > 0,
        }),
      );
    }
  }

  #commit({ count, generation }: { count: number; generation: number }) {
    const unknown = this.#unknown;

    this.#publish(count);

    if (unknown === null || generation <= unknown.after) {
      return;
    }

    this.#unknown = null;
    unknown.settle();
  }

  #publish(count: number) {
    this.#store.set(
      Object.freeze({
        status: "ready",
        value: count,
        checked: Object.freeze({ at: this.#options.now() }),
        refreshing: this.#reading > 0,
        error: null,
      }),
    );
  }

  #answer(read: { status: "ready"; value: number }): BadgeResult {
    const { error, value } = this.get();

    if (error !== null) {
      return { status: "failed", error };
    }

    return { status: "ready", value: value ?? read.value };
  }

  #describe(
    outcome: LaneOutcome<undefined>,
    write: UnknownWrite["write"],
  ): BadgeResult {
    if (outcome.status === "accepted") {
      this.#fence.supersede();
      this.#publish(write.count);

      return { status: "ready", value: write.count };
    }

    if (outcome.status === "blocked") {
      return {
        status: "failed",
        error: new ChimeError({
          code: "OUTCOME_UNKNOWN",
          operation: "badge.set",
        }),
      };
    }

    if (outcome.status === "unknown") {
      return outcome;
    }

    if (outcome.status === "rejected") {
      this.#fence.fail(write.generation);
    }

    return { status: "failed", error: outcome.error };
  }
}
