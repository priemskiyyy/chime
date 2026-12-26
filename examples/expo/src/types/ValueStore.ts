import type { ObservableValue } from "@priemskiyyy/chime";

/** A value the screens read through `get` and `subscribe`, and the lab changes with `set`. */
export type ValueStore<T> = ObservableValue<T> & { set: (next: T) => void };
