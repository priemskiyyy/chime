import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { DiagnosticEvent } from "src/types/DiagnosticEvent";
import { EventBus } from "src/utils/common/EventBus";
import { ValueStore } from "src/utils/common/ValueStore";
import { noop } from "src/utils/common/noop";

export class Diagnostics {
  #history: DiagnosticEvent[] = [];
  #sequence = 0;
  // The reporters are `noop`: a failing diagnostics listener must not record a
  // diagnostic, which would call that listener again.
  #events = new EventBus<{ entry: DiagnosticEvent }>(noop);
  #store;
  #capacity;
  #now;

  constructor(capacity: number, now: () => number) {
    this.#capacity = capacity;
    this.#now = now;
    Object.freeze(this.#history);
    this.#store = new ValueStore<{
      sequence: number;
      history: DiagnosticEvent[];
    }>(Object.freeze({ sequence: 0, history: this.#history }), noop);
  }

  get = () => this.#store.get();
  subscribe = (listener: () => void) => this.#store.subscribe(listener);
  on = (listener: (event: DiagnosticEvent) => unknown) =>
    this.#events.on("entry", listener);

  record = (code: DiagnosticCode) => {
    this.#sequence += 1;

    const entry: DiagnosticEvent = Object.freeze({
      code,
      sequence: this.#sequence,
      timestamp: this.#now(),
    });

    if (this.#capacity > 0) {
      const start = Math.max(0, this.#history.length - this.#capacity + 1);

      this.#history = [...this.#history.slice(start), entry];
      Object.freeze(this.#history);
    }

    this.#store.set(
      Object.freeze({ sequence: this.#sequence, history: this.#history }),
    );
    this.#events.emit("entry", entry);
  };

  close = () => {
    this.#events.close();
    this.#store.close();
  };
}
