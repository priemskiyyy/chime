import type { ObservableValue } from "src/types/ObservableValue";
import { noop } from "src/utils/common/noop";

export class ValueStore<TValue> {
  #value;
  #listeners = new Set<() => void>();
  #closed = false;
  #report;

  constructor(value: TValue, report: () => void) {
    this.#value = value;
    this.#report = report;
  }

  get = () => this.#value;

  set = (value: TValue) => {
    if (this.#closed || Object.is(value, this.#value)) {
      return;
    }

    this.#value = value;

    for (const listener of [...this.#listeners]) {
      // A listener that set a newer value has already notified the rest, so stop here
      // instead of notifying them twice.
      if (this.#value !== value) {
        return;
      }

      if (!this.#listeners.has(listener)) {
        continue;
      }

      try {
        listener();
      } catch {
        this.#report();
      }
    }
  };

  subscribe = (notify: () => void) => {
    if (this.#closed) {
      return noop;
    }

    const listener: () => void = () => {
      // A listener typed as void may still hand back a promise; its rejection is reported.
      Promise.resolve(notify()).catch(this.#report);
    };

    this.#listeners.add(listener);

    return () => {
      this.#listeners.delete(listener);
    };
  };

  close = () => {
    this.#closed = true;
    this.#listeners.clear();
  };

  observable: ObservableValue<TValue> = {
    get: this.get,
    subscribe: this.subscribe,
  };
}
