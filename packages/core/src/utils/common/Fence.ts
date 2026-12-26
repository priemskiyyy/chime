// The newest started call owns the snapshot. An older call that succeeds after a newer
// one began is parked, and commits only if the newer call then fails.
export class Fence<TValue> {
  #latest = 0;
  #committed = 0;
  #open = false;
  #parked: { generation: number; value: TValue } | null = null;
  #commit;

  constructor(commit: (value: TValue) => void) {
    this.#commit = commit;
  }

  begin = () => {
    this.#latest += 1;
    this.#open = true;

    return this.#latest;
  };

  current = (generation: number) => generation === this.#latest;

  supersede = () => {
    this.#latest += 1;
    this.#committed = this.#latest;
    this.#open = false;
    this.#parked = null;
  };

  succeed = (generation: number, value: TValue) => {
    if (generation <= this.#committed) {
      return;
    }

    if (generation < this.#latest && this.#open) {
      if (this.#parked === null || this.#parked.generation < generation) {
        this.#parked = { generation, value };
      }

      return;
    }

    if (generation === this.#latest) {
      this.#open = false;
    }

    this.#settle(generation, value);
  };

  fail = (generation: number) => {
    if (generation !== this.#latest) {
      return false;
    }

    this.#open = false;

    if (this.#parked !== null) {
      this.#settle(this.#parked.generation, this.#parked.value);
    }

    return true;
  };

  #settle(generation: number, value: TValue) {
    this.#committed = generation;
    this.#parked = null;
    this.#commit(value);
  }
}
