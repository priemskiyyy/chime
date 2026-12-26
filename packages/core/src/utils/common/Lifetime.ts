export class Lifetime {
  #cleanups: Array<() => void> = [];
  #active = true;
  #report;

  constructor(report: () => void) {
    this.#report = report;
  }

  get active() {
    return this.#active;
  }

  add = (cleanup: () => void) => {
    if (!this.#active) {
      this.#run(cleanup);

      return;
    }

    this.#cleanups.push(cleanup);
  };

  dispose = () => {
    if (!this.#active) {
      return;
    }

    this.#active = false;

    for (const cleanup of this.#cleanups.splice(0).reverse()) {
      this.#run(cleanup);
    }
  };

  #run(cleanup: () => void) {
    try {
      cleanup();
    } catch {
      this.#report();
    }
  }
}
