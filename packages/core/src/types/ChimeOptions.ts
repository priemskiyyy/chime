import type { ExecutionContext } from "src/types/ExecutionContext";
import type { ForegroundContext } from "src/types/ForegroundContext";
import type { ForegroundDecision } from "src/types/ForegroundDecision";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { ObservableValue } from "src/types/ObservableValue";

/**
 * Everything a Chime is built from. Construction validates these options and
 * throws a `ChimeError` with code `INVALID_CONFIGURATION` that says what is
 * allowed; it acquires nothing.
 *
 * @example
 * ```ts
 * const chime = new Chime({
 *   adapter,
 *   schema,
 *   namespace: "app",
 *   execution: appState({ sdk: AppState }),
 *   interactions: { timeout: 10_000 },
 * });
 * ```
 */
export type ChimeOptions<
  TSchema extends NotificationSchema,
  TAdapter extends NotificationAdapter,
> = {
  /**
   * The one adapter over the application's SDK. Combine a push transport
   * with a local presenter through `combine`.
   */
  adapter: TAdapter;
  /**
   * Notification names mapped to validators, or to `notification({ schema,
   * actions })` definitions. Every type, action and input the runtime
   * narrows to comes from this object.
   */
  schema: TSchema;
  /**
   * Scopes the native references the runtime mints, so two Chimes in one
   * process never claim each other's notifications. A string of 1 to 256
   * characters. Defaults to `"default"`. It is encoded into every native
   * notification id and into each iOS category id, so renaming it later
   * orphans what is already scheduled or showing under the old name: this
   * Chime can no longer list, cancel or recognize those notifications. Choose
   * it once.
   */
  namespace?: string;
  /**
   * The clock the runtime reads, returning epoch milliseconds like
   * `Date.now`. It dates `checked.at` and `captured.at` and decides expiry:
   * an `expires.at`, whether a queued command has run out of time when its
   * turn comes, and whether `trigger.at` is still in the future. The waits
   * themselves, a command's `timeout` and `interactions.timeout`, run on
   * `setTimeout` and do not read it. Defaults to `() => Date.now()`, so fake
   * timers move it.
   */
  now?: () => number;
  /**
   * What the application is doing right now. A registered, ready consumer
   * receives presses and actions unless this reads a headless runtime or an
   * app that is inactive or in the background, and an unknown reading
   * dispatches. A running attempt is abandoned only when it turns headless
   * or background, never for `inactive`, which only holds the next one. Pass
   * `appState({ sdk: AppState })` in React Native to hold interactions while
   * the app is behind. The runtime reads it from `start` until `dispose`, and
   * reads the permission again when the app returns to the front. Without it
   * the reading stays `unknown`, and a registered, ready consumer still
   * receives interactions.
   */
  execution?: ObservableValue<ExecutionContext>;
  /**
   * Decides, synchronously, whether a notification that arrives while the
   * application is in front is presented. Return `present`, `suppress` or
   * `delegate` to the SDK's own behavior; it is never asked about the
   * application's own local notifications, which are always presented. A
   * data-only message carries no text, so return `present` with the
   * `content` to show. An async function is a compile error. Without a
   * policy every notification is delegated to the SDK's own behavior.
   */
  foreground?: (
    notification: NotificationOf<NoInfer<TSchema>>,
    context: ForegroundContext,
  ) => ForegroundDecision;
  /**
   * The foreground interaction queue. It holds 32 interactions, each valid
   * for 24 hours from `captured.at` or until the notification's own
   * `expires.at`, whichever is sooner.
   */
  interactions?: {
    /**
     * How long one consumer attempt may run, in milliseconds, a whole number
     * up to 2 147 483 647. A handler still running then is abandoned and the
     * interaction becomes `uncertain`. Defaults to 30 000.
     */
    timeout?: number;
  };
  /**
   * Called with the raw error each time a call to the SDK rejects or throws,
   * and the operation that made it, such as `push.register` or `display`. It
   * is for development logging: Chime classifies the failure as
   * `NATIVE_REJECTION` and never stores, forwards or records the text, so
   * this is the one place an app can read why the SDK refused, such as a
   * missing entitlement or a bad project id. The application decides what to
   * do with the raw text. It runs synchronously, an error that is already a
   * `ChimeError` is not reported, a throw from it is contained and recorded
   * as `observer.failed`, and an adapter that settles a refusal itself, as a
   * `rejected` result, never reaches it.
   *
   * @example
   * ```ts
   * const chime = new Chime({
   *   adapter,
   *   schema,
   *   onNativeError: (error, { operation }) => {
   *     console.warn(operation, error);
   *   },
   * });
   * ```
   */
  onNativeError?: (error: unknown, context: { operation: string }) => void;
  /**
   * Redacted runtime diagnostics.
   */
  diagnostics?: {
    /**
     * How many recent diagnostic events `chime.diagnostics.get()` keeps, from
     * 0 to 10 000. Defaults to 0, which keeps none.
     */
    history?: number;
  };
};
