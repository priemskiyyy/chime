import type { ExecutionContext } from "src/types/ExecutionContext";
import type { InteractionOf } from "src/types/InteractionOf";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { PushEndpoint } from "src/types/PushEndpoint";
import type { PushSnapshot } from "src/types/PushSnapshot";
import type { ChimeError } from "src/utils/ChimeError";

/**
 * The live observations `chime.events.on` delivers, by name. Observing never
 * consumes an interaction or acknowledges application work.
 *
 * @example
 * ```ts
 * chime.events.on("received", ({ notification }) => {
 *   console.log(notification.type);
 * });
 * ```
 */
export type ChimeEvents<
  TSchema extends NotificationSchema,
  TEndpoint extends PushEndpoint,
  TNative,
> = {
  /**
   * A notification arrived and decoded against the schema.
   */
  received: {
    notification: NotificationOf<TSchema>;
    /**
     * The SDK's own event, with its concrete type.
     */
    native: TNative;
    /**
     * What the `execution` option read when the SDK reported it.
     */
    execution: ExecutionContext;
    /**
     * Which callback of the SDK reported it: the listener of a running app,
     * or its background callback, which can run without a UI.
     */
    delivery: "foreground" | "background";
    origin: "local" | "remote" | "unknown";
  };
  /**
   * The person pressed a notification, used one of its buttons or dismissed
   * it. A dismissal is observed here and never queued.
   */
  interaction: {
    interaction: InteractionOf<TSchema>;
    /**
     * The SDK's own event, with its concrete type.
     */
    native: TNative;
  };
  /**
   * A payload carried a Chime envelope that failed validation.
   */
  invalid: { error: ChimeError };
  /**
   * A payload carried no usable envelope, or one this schema does not
   * declare.
   */
  unrecognized: {
    reason: "missing-envelope" | "unknown-type" | "unsupported-version";
  };
  /**
   * The push registration snapshot changed: the addresses, their freshness
   * or the provider's opt-in. A read that finds the same state does not
   * raise it.
   */
  registrationChanged: PushSnapshot<TEndpoint>;
  /**
   * A native callback, an interaction or a background handler failed outside
   * any call, or a background action found no handler. The `ChimeError` is
   * `error`, like `invalid`.
   */
  error: { error: ChimeError };
};
