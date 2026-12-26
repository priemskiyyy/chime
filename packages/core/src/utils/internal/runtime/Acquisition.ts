// Each change of holders bumps the generation, which is what silences a sink handed
// out earlier: a sink compares its own generation before it delivers anything.
export class Acquisition {
  #holders = new Set<"startup" | "background">();
  #generation = 0;
  #options;

  constructor(options: { open: () => void; close: () => void }) {
    this.#options = options;
  }

  get generation() {
    return this.#generation;
  }

  hold = (holder: "startup" | "background") => {
    if (this.#holders.size > 0) {
      this.#holders.add(holder);

      return;
    }

    this.#generation += 1;

    try {
      this.#options.open();
    } catch (error) {
      this.#generation += 1;

      throw error;
    }

    this.#holders.add(holder);
  };

  release = (holder: "startup" | "background") => {
    if (!this.#holders.delete(holder) || this.#holders.size > 0) {
      return;
    }

    this.#generation += 1;
    this.#options.close();
  };
}
