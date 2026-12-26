import type { InputOf } from "src/types/InputOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { WireEnvelope } from "src/types/WireEnvelope";

/**
 * A schema-correlated sender request.
 *
 * @example
 * ```ts
 * const request: EnvelopeRequest<typeof Schema> = { type: "reminder", event: { id: "e1" }, data: "break" };
 * ```
 */
export type EnvelopeRequest<TSchema extends NotificationSchema> = {
  [TName in Extract<keyof TSchema, string>]: Omit<
    WireEnvelope,
    "v" | "type" | "data"
  > & {
    type: TName;
    data: InputOf<TSchema[TName]>;
  };
}[Extract<keyof TSchema, string>];
