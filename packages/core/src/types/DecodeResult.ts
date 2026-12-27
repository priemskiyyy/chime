import type { WireEnvelope } from "src/types/WireEnvelope";
import type { ChimeError } from "src/utils/ChimeError";

/**
 * The outcome of decoding one envelope. `valid` carries the typed notification
 * and the envelope. `unrecognized` means the payload is not Chime's: there is
 * no envelope, the type is not in the schema or the version is newer.
 * `invalid` carries a `ChimeError` for an envelope that breaks the schema or
 * the wire limits.
 *
 * @example
 * ```ts
 * type Decoded = DecodeResult<NotificationOf<typeof Schema>>;
 * ```
 */
export type DecodeResult<TNotification> =
  | { status: "valid"; notification: TNotification; envelope: WireEnvelope }
  | {
      status: "unrecognized";
      reason: "missing-envelope" | "unknown-type" | "unsupported-version";
    }
  | { status: "invalid"; error: ChimeError };
