import type {
  Chime,
  NotificationAdapter,
  NotificationSchema,
} from "@priemskiyyy/chime";
import type { PropsWithChildren } from "react";

import type { Register } from "src/types/Register";
import type { RegisterMissing } from "src/types/RegisterMissing";

/**
 * The props of `ChimeProvider`: a Chime over the registered schema and any
 * adapter, and the subtree that reads it. The adapter is free so a test can
 * mount a Chime over the mock, while a Chime over another schema is refused.
 * Until a Chime is registered, `chime` also accepts a message type that says
 * how to register it, so passing a typed Chime before `Register` is augmented
 * fails with that one line and not with a mismatch of every method of
 * `Chime`.
 *
 * @example
 * ```tsx
 * const props: ChimeProviderProps = { chime, children: <Application /> };
 * ```
 */
export type ChimeProviderProps = PropsWithChildren<{
  chime: Register extends { chime: Chime<infer TSchema, NotificationAdapter> }
    ? Chime<TSchema, NotificationAdapter>
    : Chime<NotificationSchema, NotificationAdapter> | RegisterMissing;
}>;
