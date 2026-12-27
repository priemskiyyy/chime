import type { PushEndpoint } from "src/types/PushEndpoint";
import type { RegistrationState } from "src/types/RegistrationState";
import type { ChimeError } from "src/utils/ChimeError";

/**
 * The device's push addresses, with how fresh they are, discriminated on
 * `status`. It says where a push can be routed, not which account or
 * installation owns the address. `checked.at` is the instant the addresses
 * were last read, in epoch milliseconds from the Chime's clock.
 *
 * @example
 * ```ts
 * const push = chime.push.get();
 *
 * if (push.status === "ready") {
 *   console.log(push.endpoints, push.checked.at);
 * }
 * ```
 */
export type PushSnapshot<TEndpoint extends PushEndpoint> =
  RegistrationState<TEndpoint> & {
    /**
     * True while a registration or a refresh is in flight.
     */
    refreshing: boolean;
  } & (
      | {
          /**
           * Before the first registration or read.
           */
          status: "uninitialized";
          checked: null;
          error: null;
        }
      | {
          /**
           * After a registration or a read answered, at `checked.at`.
           */
          status: "ready";
          checked: { at: number };
          error: null;
        }
      | {
          /**
           * The adapter has no push, or a call was refused with
           * `UNSUPPORTED_OPERATION`, which `error` then carries. A read made
           * before keeps its `checked`.
           */
          status: "unsupported";
          checked: { at: number } | null;
          error: ChimeError | null;
        }
      | {
          /**
           * The last registration or refresh failed. The addresses stay as
           * the last good read left them, `freshness` reads `stale`, and
           * `error` says why.
           */
          status: "error";
          checked: { at: number } | null;
          error: ChimeError;
        }
    );
