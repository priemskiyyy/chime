/**
 * A readable snapshot with change notifications. `subscribe` never calls back
 * at once, and a listener receives no payload: it reads the latest value with
 * `get`.
 *
 * @example
 * ```ts
 * const stop = chime.status.subscribe(() => console.log(chime.status.get()));
 * ```
 */
export type ObservableValue<TValue> = {
  get: () => TValue;
  subscribe: (listener: () => void) => () => void;
};
