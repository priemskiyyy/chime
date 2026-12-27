import type { LaneOutcome } from "src/types/internal/LaneOutcome";
import type { NativeResult } from "src/types/NativeResult";
import type { OperationOptions } from "src/types/OperationOptions";
import { ChimeError } from "src/utils/ChimeError";
import { noop } from "src/utils/common/noop";
import { waitFor } from "src/utils/common/waitFor";
import { getRemaining } from "src/utils/internal/operations/getRemaining";
import { settleNative } from "src/utils/internal/operations/settleNative";

type LaneRequest<TValue> = {
  operation: string;
  options: OperationOptions & { timeout: number };
  guard: () => ChimeError | null;
  startup: () => Promise<ChimeError | null> | null;
  gate?: () => Promise<ChimeError | null>;
  call: () => NativeResult<TValue> | Promise<NativeResult<TValue>>;
  onLate: (late: NativeResult<TValue>) => void;
  onUnknown?: (settle: () => void) => void;
};

export class Lane {
  #options;
  #tail: Promise<void> = Promise.resolve();
  #pending = 0;
  #unresolved = false;

  constructor(options: {
    now: () => number;
    signal: AbortSignal;
    onIdle: () => void;
  }) {
    this.#options = options;
  }

  run = <TValue>(
    request: LaneRequest<TValue>,
  ): Promise<LaneOutcome<TValue>> => {
    const { operation, options } = request;
    const deadline = this.#options.now() + options.timeout;
    const starting = request.startup();

    // Awaited twice: the caller stops waiting for its turn at its own deadline, and the
    // tail must not start a call whose caller has given up.
    const queued = waitFor(
      () => this.#tail,
      options,
      operation,
      "not-started",
      this.#options.signal,
    );

    const execution = this.#tail.then(
      async (): Promise<LaneOutcome<TValue>> => {
        const turn = await queued;

        if (turn.status === "failed") {
          return { status: "refused", error: turn.error };
        }

        return this.#execute(request, deadline, starting);
      },
    );

    this.#pending += 1;
    this.#tail = execution.then(this.#finish, this.#finish);

    return queued.then((turn) => {
      if (turn.status === "failed") {
        return { status: "refused", error: turn.error };
      }

      return execution;
    });
  };

  async #execute<TValue>(
    request: LaneRequest<TValue>,
    deadline: number,
    starting: Promise<ChimeError | null> | null,
  ): Promise<LaneOutcome<TValue>> {
    const { operation, options } = request;
    // A start may begin while this call waits for its turn, and the call must wait for it too.
    const startup = starting ?? request.startup();

    if (startup !== null) {
      const startupError = await this.#admit(() => startup, request, deadline);

      if (startupError !== null) {
        return { status: "refused", error: startupError };
      }
    }

    const failure = request.guard();

    if (failure !== null) {
      return { status: "refused", error: failure };
    }

    if (this.#unresolved) {
      return { status: "blocked" };
    }

    const refusal = await this.#admit(request.gate, request, deadline);

    if (refusal !== null) {
      return { status: "refused", error: refusal };
    }

    const remaining = getRemaining(options, deadline, this.#options.now());
    const reason = this.#getEnd(options, remaining);

    // Asked right before the call, because the caller or the lifetime may have ended after the gate answered.
    if (reason !== null) {
      return {
        status: "refused",
        error: new ChimeError({ code: reason, operation }),
      };
    }

    const attempt = settleNative(request.call, operation);

    const waited = await waitFor(
      () => attempt,
      { ...options, timeout: remaining },
      operation,
      "unknown",
      this.#options.signal,
    );

    if (waited.status === "failed") {
      this.#lockUntilSettled(attempt, request);

      return { status: "unknown", error: waited.error };
    }

    return waited.value;
  }

  #getEnd({ signal }: OperationOptions, remaining: number) {
    if (this.#options.signal.aborted) {
      return "DISPOSED";
    }

    if (signal?.aborted) {
      return "CANCELLED";
    }

    if (remaining === 0) {
      return "TIMEOUT";
    }

    return null;
  }

  async #admit<TValue>(
    step: (() => Promise<ChimeError | null>) | undefined,
    request: LaneRequest<TValue>,
    deadline: number,
  ): Promise<ChimeError | null> {
    if (step === undefined) {
      return null;
    }

    const admitted = await waitFor(
      step,
      {
        ...request.options,
        timeout: getRemaining(request.options, deadline, this.#options.now()),
      },
      request.operation,
      "not-started",
      this.#options.signal,
    );

    if (admitted.status === "failed") {
      return admitted.error;
    }

    return admitted.value;
  }

  #lockUntilSettled<TValue>(
    attempt: Promise<NativeResult<TValue>>,
    request: LaneRequest<TValue>,
  ) {
    let settled = false;

    const unlock = () => {
      if (settled || this.#options.signal.aborted) {
        return false;
      }

      settled = true;
      this.#unresolved = false;

      return true;
    };

    // Nothing may follow an unresolved call on this id: it could repeat an effect the
    // call may already have had.
    this.#unresolved = true;
    request.onUnknown?.(() => {
      if (unlock()) {
        this.#release();
      }
    });
    attempt
      .then((late) => {
        if (unlock()) {
          request.onLate(late);
          this.#release();
        }
      })
      .catch(noop);
  }

  #finish = () => {
    this.#pending -= 1;
    this.#release();
  };

  #release() {
    if (this.#pending === 0 && !this.#unresolved) {
      this.#options.onIdle();
    }
  }
}
