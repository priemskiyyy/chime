import { noop } from "src/utils/common/noop";

export class EventBus<TEvents> {
  #listeners: {
    [TName in keyof TEvents]?: Set<(event: TEvents[TName]) => Promise<void>>;
  } = {};
  #closed = false;
  #report;

  constructor(report: () => void) {
    this.#report = report;
  }

  on = <TName extends keyof TEvents>(
    name: TName,
    handler: (event: TEvents[TName]) => unknown,
  ) => {
    if (this.#closed) {
      return noop;
    }

    const registration = async (event: TEvents[TName]) => {
      await handler(event);
    };

    const listeners = this.#listeners[name] ?? new Set<typeof registration>();

    this.#listeners[name] = listeners;
    listeners.add(registration);

    return () => {
      listeners.delete(registration);
    };
  };

  emit = <TName extends keyof TEvents>(name: TName, event: TEvents[TName]) => {
    const listeners = this.#listeners[name];

    if (this.#closed || listeners === undefined) {
      return;
    }

    for (const handler of [...listeners]) {
      if (!listeners.has(handler)) {
        continue;
      }

      handler(event).catch(this.#report);
    }
  };

  close = () => {
    this.#closed = true;

    for (const key in this.#listeners) {
      this.#listeners[key]?.clear();
    }
  };
}
