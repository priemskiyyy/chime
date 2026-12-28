import type { ConsumerOptions } from "src/types/ConsumerOptions";
import type { ConsumerRegistration } from "src/types/ConsumerRegistration";
import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { Failure } from "src/types/Failure";
import type { HandlingContext } from "src/types/HandlingContext";
import type { InteractionSummary } from "src/types/InteractionSummary";
import type { InteractionAdmission } from "src/types/internal/InteractionAdmission";
import type { ValidatedInteraction } from "src/types/internal/ValidatedInteraction";
import { ChimeError } from "src/utils/ChimeError";
import { isExpired } from "src/utils/common/isExpired";
import { noop } from "src/utils/common/noop";
import { ValueStore } from "src/utils/common/ValueStore";
import { waitFor } from "src/utils/common/waitFor";

type RecordEntry<TInteraction> = {
  summary: InteractionSummary;
  value: TInteraction;
  admission: InteractionAdmission;
  scope: string | null;
};
type Consumer<TInteraction> = {
  ready: boolean;
  handler: (
    interaction: TInteraction,
    context: HandlingContext,
  ) => void | Promise<void>;
};
type Attempt<TInteraction> = {
  record: RecordEntry<TInteraction>;
  controller: AbortController;
  // What the record was before this attempt, until the handler begins.
  waiting: InteractionSummary | null;
};

export class InteractionCoordinator<
  TInteraction extends Pick<
    ValidatedInteraction,
    "type" | "interaction" | "captured"
  > & {
    kind: "press" | "action";
    execution: "foreground";
  },
> {
  #records = new Map<string, RecordEntry<TInteraction>>();
  #consumer: Consumer<TInteraction> | null = null;
  #attempt: Attempt<TInteraction> | null = null;
  // The last one the application named. A consumer that leaves names nobody else, so it stays.
  #scope: string | null = null;
  #enabled = false;
  #disposed = false;
  #store;
  #options;

  constructor(options: {
    capacity: number;
    timeout: number;
    now: () => number;
    report: (code: DiagnosticCode) => void;
  }) {
    this.#options = options;

    const summaries: InteractionSummary[] = [];

    Object.freeze(summaries);
    this.#store = new ValueStore<InteractionSummary[]>(summaries, () =>
      options.report("observer.failed"),
    );
  }

  get = () => this.#store.get();
  subscribe = (listener: () => void) => this.#store.subscribe(listener);

  admit = (
    interaction: TInteraction,
    admission: InteractionAdmission,
  ): { status: "accepted" } | Failure => {
    if (isExpired(admission.expires, this.#options.now())) {
      return this.#failure("EXPIRED");
    }

    const expired = [...this.#records.values()].filter(
      ({ summary, admission: { expires } }) =>
        summary.state !== "handling" && isExpired(expires, this.#options.now()),
    );

    for (const { summary } of expired) {
      this.#records.delete(summary.id);
    }

    if (this.#records.size >= this.#options.capacity) {
      return this.#failure("QUEUE_OVERFLOW");
    }

    this.#records.set(interaction.interaction.id, {
      value: interaction,
      admission,
      scope: this.#scope,
      summary: {
        id: interaction.interaction.id,
        type: interaction.type,
        kind: interaction.kind,
        state: "pending",
        captured: interaction.captured,
        attempts: 0,
        reason: null,
      },
    });
    // Told once the press has its scope: whoever hears it may sign the person out, and the press leaves with them.
    expired.forEach(() => this.#options.report("interaction.expired"));
    this.#publish();
    this.#pump();

    return { status: "accepted" };
  };

  enable = (mode: "open" | "held" | "abandoned") => {
    this.#enabled = mode === "open";

    if (mode === "abandoned") {
      this.#invalidate();
    }

    this.#pump();
  };

  consume = (
    handler: Consumer<TInteraction>["handler"],
    options: ConsumerOptions,
  ): ConsumerRegistration => {
    if (this.#disposed) {
      throw new ChimeError({
        code: "DISPOSED",
        operation: "interactions.consume",
      });
    }

    if (this.#consumer !== null) {
      throw new ChimeError({
        code: "INTERACTION_CONSUMER_CONFLICT",
        operation: "interactions.consume",
      });
    }

    const consumer: Consumer<TInteraction> = {
      handler,
      ready: options.ready,
    };

    this.#consumer = consumer;
    this.#enter(options.scope ?? null);
    this.#pump();

    return {
      update: (next) => {
        if (this.#consumer !== consumer) {
          return;
        }

        const scope = next.scope ?? null;

        if (next.ready === consumer.ready && scope === this.#scope) {
          return;
        }

        consumer.ready = next.ready;

        if (scope !== this.#scope) {
          this.#enter(scope);
        } else if (!next.ready) {
          this.#invalidate();
        }

        this.#pump();
      },
      dispose: () => {
        if (this.#consumer !== consumer) {
          return;
        }

        this.#consumer = null;
        this.#invalidate();
      },
    };
  };

  retry = async (
    id: string,
    options: { uncertain?: boolean } = {},
  ): Promise<{ status: "pending" } | Failure> => {
    if (this.#disposed) {
      return this.#failure("DISPOSED");
    }

    const record = this.#records.get(id);

    if (
      record === undefined ||
      record.summary.state === "handling" ||
      record.summary.state === "pending"
    ) {
      return this.#failure("NOT_CURRENT");
    }

    if (record.summary.state === "uncertain" && options.uncertain !== true) {
      return this.#failure("OUTCOME_UNKNOWN");
    }

    if (isExpired(record.admission.expires, this.#options.now())) {
      this.#expire(record);
      this.#publish();

      return this.#failure("EXPIRED");
    }

    record.summary = { ...record.summary, state: "pending", reason: null };
    this.#publish();
    this.#pump();

    return { status: "pending" };
  };

  discard = async (id: string): Promise<{ status: "discarded" } | Failure> => {
    if (this.#disposed) {
      return this.#failure("DISPOSED");
    }

    const record = this.#records.get(id);

    if (record === undefined || record.summary.state === "handling") {
      return this.#failure("NOT_CURRENT");
    }

    this.#records.delete(id);
    this.#publish();

    return { status: "discarded" };
  };

  dispose = () => {
    this.#disposed = true;
    this.#consumer = null;
    this.#invalidate();
    this.#records.clear();

    // Whoever ends the Chime can do so between the end of a press and the moment the queue tells it.
    if (this.#store.get().length > 0) {
      this.#publish();
    }

    this.#store.close();
  };

  #enter(scope: string | null) {
    const left = this.#scope;

    if (scope === left) {
      return;
    }

    this.#scope = scope;

    const dropped =
      left === null
        ? []
        : [...this.#records.values()].filter((record) => record.scope === left);

    for (const { summary } of dropped) {
      this.#records.delete(summary.id);
    }

    if (this.#attempt !== null) {
      this.#invalidate();
    } else if (dropped.length > 0) {
      this.#publish();
    }

    dropped.forEach(() => this.#options.report("interaction.dropped"));
  }

  #invalidate() {
    const attempt = this.#attempt;

    if (attempt === null) {
      return;
    }

    this.#attempt = null;

    if (attempt.waiting !== null) {
      attempt.record.summary = attempt.waiting;
      this.#publish();

      return;
    }

    attempt.record.summary = {
      ...attempt.record.summary,
      state: "uncertain",
      reason: "OUTCOME_UNKNOWN",
    };
    attempt.controller.abort();
    this.#publish();
    this.#options.report("interaction.uncertain");
  }

  #pump() {
    if (this.#getIdleConsumer() === null) {
      return;
    }

    const record = this.#next();

    // Dropping an expired record tells the subscribers, and one of them may have changed the consumer or begun the next attempt.
    const consumer = this.#getIdleConsumer();

    if (record === null || consumer === null) {
      return;
    }

    this.#start(consumer, record);
  }

  // The one that can take a press right now.
  #getIdleConsumer() {
    if (
      !this.#enabled ||
      this.#attempt !== null ||
      this.#consumer?.ready !== true
    ) {
      return null;
    }

    return this.#consumer;
  }

  #next() {
    for (const record of this.#records.values()) {
      if (record.summary.state !== "pending") {
        continue;
      }

      if (isExpired(record.admission.expires, this.#options.now())) {
        this.#expire(record);
        this.#publish();
        continue;
      }

      return record;
    }

    return null;
  }

  #expire(record: RecordEntry<TInteraction>) {
    this.#records.delete(record.summary.id);
    this.#options.report("interaction.expired");
  }

  #start(consumer: Consumer<TInteraction>, record: RecordEntry<TInteraction>) {
    const attempt: Attempt<TInteraction> = {
      record,
      controller: new AbortController(),
      waiting: record.summary,
    };

    this.#attempt = attempt;
    record.summary = {
      ...record.summary,
      state: "handling",
      attempts: record.summary.attempts + 1,
    };
    this.#publish();

    // A subscriber may have disposed the consumer or the Chime, which abandoned this attempt.
    if (this.#attempt !== attempt) {
      return;
    }

    attempt.waiting = null;
    // From here on it is a press of this person, also when it came before anybody was known.
    record.scope = this.#scope;

    const context: HandlingContext = {
      signal: attempt.controller.signal,
      idempotency: record.admission.idempotency,
    };

    waitFor(
      () => consumer.handler(record.value, context),
      { timeout: this.#options.timeout },
      "interactions.handle",
      "unknown",
      attempt.controller.signal,
    )
      .then((result) => this.#settle(attempt, result))
      .catch(noop);
  }

  #settle(
    attempt: Attempt<TInteraction>,
    result: { status: "completed"; value: void } | Failure,
  ) {
    if (this.#attempt !== attempt) {
      return;
    }

    const { record, controller } = attempt;

    this.#attempt = null;

    if (result.status === "completed") {
      this.#records.delete(record.summary.id);
      this.#options.report("interaction.completed");
    } else {
      const timedOut = result.error.code === "TIMEOUT";

      record.summary = {
        ...record.summary,
        state: timedOut ? "uncertain" : "failed",
        reason: timedOut ? "OUTCOME_UNKNOWN" : "HANDLER_FAILED",
      };
      controller.abort();
      this.#options.report(
        timedOut ? "interaction.uncertain" : "interaction.failed",
      );
    }

    this.#publish();
    this.#pump();
  }

  #publish() {
    const summaries = [...this.#records.values()].map(({ summary }) =>
      Object.freeze({
        ...summary,
        captured: Object.freeze({ ...summary.captured }),
      }),
    );

    Object.freeze(summaries);
    this.#store.set(summaries);
  }

  #failure(code: ChimeError["code"]): Failure {
    return {
      status: "failed",
      error: new ChimeError({ code, operation: "interactions" }),
    };
  }
}
