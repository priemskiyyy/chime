import type { NativePorts } from "src/types/NativePorts";
import type { PushEndpoint } from "src/types/PushEndpoint";

/**
 * Preserves live SDK event types without inventing native context on replay.
 *
 * @example
 * ```ts
 * type NativeEvent = NativeEventOf<typeof adapter>;
 * ```
 */
export type NativeEventOf<TAdapter> = TAdapter extends {
  acquire: (...args: never[]) => {
    ports: NativePorts<PushEndpoint, infer TEvent>;
  };
}
  ? TEvent
  : never;
