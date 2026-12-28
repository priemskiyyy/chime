import type { AdapterSink } from "src/types/AdapterSink";
import type { BackgroundContext } from "src/types/BackgroundContext";
import type { BackgroundEvent } from "src/types/BackgroundEvent";
import type { ChimeErrorCode } from "src/types/ChimeErrorCode";
import type { ChimeOptions } from "src/types/ChimeOptions";
import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { EndpointOf } from "src/types/EndpointOf";
import type { ExecutionContext } from "src/types/ExecutionContext";
import type { Failure } from "src/types/Failure";
import type { ForegroundInteractionOf } from "src/types/ForegroundInteractionOf";
import type { LocalNotificationRequest } from "src/types/LocalNotificationRequest";
import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NativePorts } from "src/types/NativePorts";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationRef } from "src/types/NotificationRef";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { Operation } from "src/types/Operation";
import type { OperationOptions } from "src/types/OperationOptions";
import type { RuntimeStatus } from "src/types/RuntimeStatus";
import type { StartupReport } from "src/types/StartupReport";
import { ChimeError } from "src/utils/ChimeError";
import { createDeferred } from "src/utils/common/createDeferred";
import { noop } from "src/utils/common/noop";
import { ValueStore } from "src/utils/common/ValueStore";
import { waitFor } from "src/utils/common/waitFor";
import { INTERACTION_CAPACITY } from "src/utils/constants/limits";
import { getNativeSnapshot } from "src/utils/internal/adapters/getNativeSnapshot";
import { getTypedRegistration } from "src/utils/internal/adapters/getTypedRegistration";
import { Diagnostics } from "src/utils/internal/diagnostics/Diagnostics";
import { InteractionCoordinator } from "src/utils/internal/interactions/InteractionCoordinator";
import { BadgeStore } from "src/utils/internal/operations/BadgeStore";
import { NativeOperations } from "src/utils/internal/operations/NativeOperations";
import { readOptions } from "src/utils/internal/options/readOptions";
import { PermissionStore } from "src/utils/internal/permissions/PermissionStore";
import { RegistrationStore } from "src/utils/internal/registration/RegistrationStore";
import { Acquisition } from "src/utils/internal/runtime/Acquisition";
import { ConnectionOwner } from "src/utils/internal/runtime/ConnectionOwner";
import { Ingress } from "src/utils/internal/runtime/Ingress";
import { isAway } from "src/utils/internal/runtime/isAway";
import { getDefinitions } from "src/utils/internal/schema/getDefinitions";

/**
 * Owns one application's typed notification lifecycle: a schema, one adapter
 * over the application's SDK, permission and registration state, the
 * interaction queue, native operations and diagnostics. Construction is
 * passive; `start` acquires the native resources and `dispose` ends the
 * lifetime for good.
 *
 * @example
 * ```ts
 * const chime = new Chime({ adapter, schema, namespace: "app" });
 *
 * await chime.start();
 * ```
 */
export class Chime<
  TSchema extends NotificationSchema,
  TAdapter extends NotificationAdapter,
> {
  #options;
  #disposal = new AbortController();
  #status = new ValueStore<RuntimeStatus>(
    Object.freeze({ state: "idle", error: null }),
    () => this.#report("observer.failed"),
  );
  #owner: ConnectionOwner<TAdapter>;
  #acquisition = new Acquisition({
    open: () => this.#open(),
    close: () => this.#owner.close(),
  });
  #diagnostics;
  #interaction;
  #permissions;
  #push;
  #operations;
  #ingress: Ingress<TSchema, EndpointOf<TAdapter>, TAdapter>;
  #starting: Promise<StartupReport> | null = null;
  #background: {
    handler: object;
    promise: Promise<{ status: "registered" } | Failure>;
  } | null = null;
  #badge;
  #initial = new WeakSet<object>();
  #unopened = false;
  #openings = 0;
  #executionCleanup: (() => void) | null = null;
  #execution: ExecutionContext = Object.freeze({
    runtime: "unknown",
    visibility: "unknown",
  });

  constructor(options: ChimeOptions<TSchema, TAdapter>) {
    const { namespace, now, timeout, history } = readOptions(options);

    this.#options = options;

    const { descriptor } = options.adapter;

    const definitions = getDefinitions({
      schema: options.schema,
      descriptor,
      namespace,
    });

    this.#diagnostics = new Diagnostics(history, now);
    this.#interaction = new InteractionCoordinator<
      ForegroundInteractionOf<TSchema>
    >({
      capacity: INTERACTION_CAPACITY,
      timeout,
      now,
      report: this.#report,
    });
    this.#owner = new ConnectionOwner({
      adapter: options.adapter,
      namespace,
      definitions,
      now,
      sink: this.#sink,
      onNativeError:
        options.onNativeError === undefined ? null : this.#reportNativeError,
      report: this.#report,
    });

    this.#permissions = new PermissionStore({
      supported: descriptor.operations.includes("permission.read"),
      port: this.#permissionPort,
      guard: this.#guard,
      started: this.#awaitStart,
      now,
      signal: this.#disposal.signal,
      report: () => this.#report("observer.failed"),
    });

    this.#operations = new NativeOperations({
      schema: options.schema,
      definitions,
      namespace,
      descriptor,
      ports: this.#ports,
      guard: this.#guard,
      started: this.#awaitStart,
      presentationGuard: this.#presentationGuard,
      commits: this.#permissions.commits,
      readDenied: this.#permissions.readDenied,
      ready: this.#owner.ready,
      now,
      signal: this.#disposal.signal,
      report: this.#report,
    });
    this.#ingress = new Ingress({
      schema: options.schema,
      adapter: options.adapter,
      namespace,
      displayOwner: descriptor.operations.includes("display")
        ? descriptor.id
        : null,
      now,
      interactions: this.#interaction,
      foreground: options.foreground,
      present: this.#operations.present,
      report: this.#report,
    });
    this.#push = new RegistrationStore<EndpointOf<TAdapter>>({
      supported: descriptor.operations.includes("push.register"),
      port: this.#pushPort,
      guard: this.#guard,
      started: this.#awaitStart,
      now,
      signal: this.#disposal.signal,
      changed: (snapshot) => {
        this.#ingress.events.emit("registrationChanged", snapshot);
      },
      report: () => this.#report("observer.failed"),
    });

    this.#badge = new BadgeStore({
      supported:
        descriptor.operations.includes("badge.read") ||
        descriptor.operations.includes("badge.set"),
      port: () => this.#ports()?.badge,
      read: this.#read,
      guard: this.#guard,
      started: this.#awaitStart,
      now,
      signal: this.#disposal.signal,
      report: () => this.#report("observer.failed"),
    });

    const operations = [...descriptor.operations];

    Object.freeze(operations);
    this.status = this.#status.observable;
    this.operations = operations;
    this.events = {
      /**
       * Subscribes a handler to one live event by name and returns the
       * function that stops it. A handler may be async; a throw or a
       * rejection is reported to diagnostics and never reaches the runtime.
       * Nothing is delivered after `dispose`.
       *
       * @example
       * ```ts
       * const stop = chime.events.on("received", ({ notification }) => {
       *   console.log(notification.type);
       * });
       * ```
       */
      on: this.#ingress.events.on,
    };
    this.diagnostics = {
      /**
       * The latest `sequence` and the most recent events, as many as
       * `diagnostics.history` keeps (none by default).
       *
       * @example
       * ```ts
       * const { sequence, history } = chime.diagnostics.get();
       * ```
       */
      get: this.#diagnostics.get,
      /**
       * Calls back after each recorded event, with no payload. It never calls
       * back at once; read the latest with `get`.
       *
       * @example
       * ```ts
       * const stop = chime.diagnostics.subscribe(() => {
       *   console.log(chime.diagnostics.get().sequence);
       * });
       * ```
       */
      subscribe: this.#diagnostics.subscribe,
      /**
       * Calls the listener with each redacted event as it is recorded and
       * returns the function that stops it.
       *
       * @example
       * ```ts
       * const stop = chime.diagnostics.on((event) => {
       *   console.log(event.code);
       * });
       * ```
       */
      on: this.#diagnostics.on,
    };
    this.permissions = {
      /**
       * The last known OS settings. It never asks the OS: call `refresh` to
       * read them again. The reads that `display` and `schedule` make publish
       * only a change, so `checked` is the last read that did.
       *
       * @example
       * ```ts
       * const { authorization } = chime.permissions.get();
       * ```
       */
      get: this.#permissions.get,
      /**
       * Calls back after each change to the snapshot, with no payload. It
       * never calls back at once; read the latest with `get`.
       *
       * @example
       * ```ts
       * const stop = chime.permissions.subscribe(() => {
       *   console.log(chime.permissions.get().authorization);
       * });
       * ```
       */
      subscribe: this.#permissions.subscribe,
      /**
       * Reads the OS settings again, without a prompt. A read already in
       * flight is joined, and one that the app's return to the front has
       * replaced resolves with the newer answer. While a prompt is open it resolves the current
       * snapshot at once and starts no read, so awaiting it never waits for
       * the person; the prompt commits its own answer. A failed read keeps the
       * old settings and records the `error`. A call that `dispose`
       * interrupts, or that fails while a newer call owns the snapshot,
       * resolves the snapshot as it stands and changes nothing.
       *
       * @example
       * ```ts
       * const snapshot = await chime.permissions.refresh();
       * ```
       */
      refresh: this.#permissions.refresh,
      /**
       * Shows the OS permission prompt. Calls with the same options in
       * flight join, and different options resolve a snapshot whose `error`
       * is `PERMISSION_REQUEST_CONFLICT`. Omitted options default to `alert`,
       * `sound` and `badge` true and `provisional` false. It waits for the
       * person for as long as the prompt is up. Where the OS will not prompt
       * again, which `canAsk` reads as `no`, it resolves the snapshot as it
       * is. A `display` or `schedule` made while the prompt is open is
       * submitted without waiting for it, so await `request()` first.
       *
       * @example
       * ```ts
       * const snapshot = await chime.permissions.request({ provisional: true });
       * ```
       */
      request: this.#permissions.request,
      /**
       * Opens the system settings page for the app, where the person can
       * change permission after denying it. It resolves `{ status:
       * "submitted" }` when the SDK accepted the call, which is not proof the
       * page opened, or a failure, and fails with `UNSUPPORTED_OPERATION`
       * where the adapter has no such call.
       *
       * @example
       * ```ts
       * const result = await chime.permissions.openSettings();
       * ```
       */
      openSettings: async (): Promise<{ status: "submitted" } | Failure> => {
        const result = await this.#read("settings.open", () =>
          this.#permissionPort()?.settings?.(),
        );

        if (result.status === "failed") {
          return result;
        }

        return { status: "submitted" };
      },
    };
    this.push = {
      /**
       * The device's push addresses as last known. It never asks the SDK:
       * call `register` or `refresh`.
       *
       * @example
       * ```ts
       * const [endpoint] = chime.push.get().endpoints;
       * ```
       */
      get: this.#push.get,
      /**
       * Calls back after each change to the snapshot, with no payload. It
       * never calls back at once; read the latest with `get`.
       *
       * @example
       * ```ts
       * const stop = chime.push.subscribe(() => {
       *   console.log(chime.push.get().endpoints);
       * });
       * ```
       */
      subscribe: this.#push.subscribe,
      /**
       * Acquires the device's push address. Calls of the same kind in flight
       * join. When a `refresh()` has started after a `register()` and both
       * succeed, the newer result wins and the older one is dropped even if it
       * settles first. A newer call that fails never discards an older
       * success. Each call resolves the current snapshot, so one that
       * `dispose` interrupts, or that fails behind a newer call, resolves it
       * as it stands and changes nothing.
       *
       * @example
       * ```ts
       * const snapshot = await chime.push.register();
       * ```
       */
      register: this.#push.register,
      /**
       * Reads the push address again. Calls of the same kind in flight join.
       * When a `register()` has started after a `refresh()` and both succeed,
       * the newer result wins and the older one is dropped. A newer call that
       * fails never discards an older success, and a rotation the SDK reports
       * outranks any read in flight. A call that `dispose` interrupts, or that
       * fails behind a newer call, resolves the current snapshot as it stands
       * and changes nothing.
       *
       * @example
       * ```ts
       * const snapshot = await chime.push.refresh();
       * ```
       */
      refresh: this.#push.refresh,
    };
    this.interactions = {
      /**
       * The queue of foreground presses and actions as summaries, without
       * their data or reply text.
       *
       * @example
       * ```ts
       * const pending = chime.interactions
       *   .get()
       *   .filter(({ state }) => state === "pending");
       * ```
       */
      get: this.#interaction.get,
      /**
       * Calls back after each change to the queue, with no payload. It never
       * calls back at once; read the latest with `get`.
       *
       * @example
       * ```ts
       * const stop = chime.interactions.subscribe(() => {
       *   console.log(chime.interactions.get().length);
       * });
       * ```
       */
      subscribe: this.#interaction.subscribe,
      /**
       * Registers the one consumer of the queue. It receives one interaction
       * at a time, oldest first, while `ready` is true and `execution` does
       * not read a headless runtime or an app that is inactive or in the
       * background. Returning completes and removes the interaction, a throw
       * parks it as `failed`, and running past `interactions.timeout` parks
       * it as `uncertain`. A running attempt is also abandoned as `uncertain`
       * when `execution` turns headless or background, but not when the app
       * turns inactive, which iOS reports for a system dialog or the app
       * switcher: that only holds the next interaction. The handler is typed
       * by the schema: the interaction narrows by `type`, then `action`, then
       * `input`. It returns `void | Promise<void>`, so an arrow that returns
       * another API's promise, such as `(interaction) => api.send(interaction)`,
       * does not compile: give it a block body.
       *
       * `ready` is required: pass `false` until the application can act on an
       * interaction, such as before navigation is mounted. `scope` is a key
       * such as the signed-in user's id. Changing it, or turning `ready` off,
       * abandons a running attempt as `uncertain`, and `registration.update`
       * changes both on the live registration. An interaction belongs to the
       * scope it arrived under, and leaving a scope that is not `null` drops
       * its interactions, each told as `interaction.dropped` in
       * `diagnostics`. One that arrived under `null` waits for whoever comes.
       *
       * Throws `INTERACTION_CONSUMER_CONFLICT` while a consumer is registered
       * and `DISPOSED` after `dispose`. Dispose the registration to free the
       * slot.
       *
       * @example
       * ```ts
       * const registration = chime.interactions.consume(
       *   async (interaction, { signal }) => {
       *     if (interaction.type === "message" && interaction.action === "reply") {
       *       await sendReply(interaction.input, signal);
       *     }
       *   },
       *   { ready: true, scope: userId },
       * );
       * ```
       */
      consume: this.#interaction.consume,
      /**
       * Moves a `failed` interaction back to `pending`. An `uncertain` one
       * needs `{ uncertain: true }`, because its earlier attempt may have
       * taken effect. It resolves `{ status: "pending" }`, or a failure:
       * `NOT_CURRENT` for an unknown, pending or running interaction,
       * `OUTCOME_UNKNOWN` for an uncertain one without the option and
       * `EXPIRED` past its validity.
       *
       * @example
       * ```ts
       * const result = await chime.interactions.retry(id);
       * ```
       */
      retry: this.#interaction.retry,
      /**
       * Removes a queued interaction that is not running. It resolves
       * `{ status: "discarded" }`, or a `NOT_CURRENT` or `DISPOSED` failure.
       *
       * @example
       * ```ts
       * await chime.interactions.discard(id);
       * ```
       */
      discard: this.#interaction.discard,
    };
    this.displayed = {
      /**
       * Reads the notifications the SDK reports as showing, as references.
       * `completeness` says whether the list may be missing entries. It
       * resolves `{ status: "ready", value }` or a failure.
       *
       * @example
       * ```ts
       * const result = await chime.displayed.list();
       * ```
       */
      list: () =>
        this.#read("displayed.list", () => this.#ports()?.displayed?.list()),
      /**
       * Removes one of the application's notifications from the notification
       * list, by the `id` it was displayed with or by its reference. A
       * reference from another namespace or adapter fails with
       * `OWNERSHIP_MISMATCH`. `submitted` means the SDK accepted the
       * removal, not that the notification left the screen.
       *
       * @example
       * ```ts
       * const result = await chime.displayed.dismiss("break", { timeout: 5_000 });
       * ```
       */
      dismiss: (ref: string | NotificationRef, options?: OperationOptions) =>
        this.#operations.remove("displayed", ref, options),
    };
    this.scheduled = {
      /**
       * Reads the notifications the SDK has scheduled and not yet fired, as
       * references. `completeness` says whether the list may be missing
       * entries. It resolves `{ status: "ready", value }` or a failure.
       *
       * @example
       * ```ts
       * const result = await chime.scheduled.list();
       * ```
       */
      list: () =>
        this.#read("scheduled.list", () => this.#ports()?.scheduled?.list()),
      /**
       * Cancels one scheduled notification before it fires, by the `id` it
       * was scheduled with or by its reference. Cancelling is not rollback:
       * one that has already fired stays shown. A reference from another
       * namespace or adapter fails with `OWNERSHIP_MISMATCH`.
       *
       * @example
       * ```ts
       * const result = await chime.scheduled.cancel("break");
       * ```
       */
      cancel: (ref: string | NotificationRef, options?: OperationOptions) =>
        this.#operations.remove("scheduled", ref, options),
    };
    this.badge = {
      /**
       * The app icon badge count as last read or written, with when
       * (`checked`) and whether it is in doubt (`status: "error"`, which keeps
       * the last count). It never asks the SDK: a push or the OS can change the
       * real count at any time, so judge it by `checked` or call `refresh`.
       *
       * @example
       * ```ts
       * const { value, checked } = chime.badge.get();
       * ```
       */
      get: this.#badge.get,
      /**
       * Calls back after each change to the badge, with no payload. It never
       * calls back at once; read the latest with `get`.
       *
       * @example
       * ```ts
       * const stop = chime.badge.subscribe(() => {
       *   console.log(chime.badge.get());
       * });
       * ```
       */
      subscribe: this.#badge.subscribe,
      /**
       * Reads the badge count from the SDK and resolves the count `get()`
       * then holds, as `{ status: "ready", value }`, or a failure. Of several
       * reads in flight the newest one started commits, and an older success
       * only survives a newer failure. A failed read sets `status` to `error`
       * and keeps the last count. A read made after a write whose outcome was
       * unknown settles it: a count equal to the written one means it was
       * applied, any other that it was not, and writes may proceed again.
       *
       * @example
       * ```ts
       * const result = await chime.badge.refresh();
       * ```
       */
      refresh: this.#badge.refresh,
      /**
       * Writes the badge count, a whole number from 0, as `count`. Writes run
       * one after another. If a write may have taken effect, it resolves
       * `unknown`, the snapshot reads `error` with `OUTCOME_UNKNOWN`, and
       * further writes fail with `OUTCOME_UNKNOWN`, without reaching the SDK,
       * until the SDK settles that call or a later `refresh()` does. An invalid
       * `options.timeout` rejects.
       *
       * @example
       * ```ts
       * const result = await chime.badge.set(3);
       * ```
       */
      set: this.#badge.set,
    };
  }

  /**
   * The runtime's state as an observable snapshot: `idle` until `start`,
   * then `starting`, `active`, `failed` or `disposed`.
   *
   * @example
   * ```ts
   * const stop = chime.status.subscribe(() => {
   *   console.log(chime.status.get().state);
   * });
   * ```
   */
  status;
  /**
   * The operations the adapter declares, frozen. A call to one that is absent
   * resolves `UNSUPPORTED_OPERATION`.
   *
   * @example
   * ```ts
   * const canSchedule = chime.operations.includes("schedule");
   * ```
   */
  operations: Operation[];
  /**
   * Live observations by event name: `received`, `interaction`, `invalid`,
   * `unrecognized`, `registrationChanged` and `error`. Observing never
   * consumes an interaction.
   *
   * @example
   * ```ts
   * chime.events.on("registrationChanged", ({ endpoints }) => {
   *   syncTokens(endpoints);
   * });
   * ```
   */
  events;
  /**
   * Redacted runtime diagnostics: codes and counters, never payloads or
   * provider text.
   *
   * @example
   * ```ts
   * const stop = chime.diagnostics.on((event) => {
   *   console.log(event.code);
   * });
   * ```
   */
  diagnostics;
  /**
   * The OS notification permission: the last known settings, a read, the
   * prompt, and the settings page.
   *
   * @example
   * ```ts
   * const snapshot = await chime.permissions.request();
   * ```
   */
  permissions;
  /**
   * The device's push registration: the last known addresses, registering
   * and reading again.
   *
   * @example
   * ```ts
   * const snapshot = await chime.push.register();
   * ```
   */
  push;
  /**
   * The queue of foreground presses and actions, with its one consumer, and
   * retry and discard for what the consumer could not finish.
   *
   * @example
   * ```ts
   * const registration = chime.interactions.consume(handler, { ready: true });
   * ```
   */
  interactions;
  /**
   * The application's notifications the SDK reports as showing, and removing
   * them.
   *
   * @example
   * ```ts
   * await chime.displayed.dismiss("break");
   * ```
   */
  displayed;
  /**
   * The application's notifications waiting to fire, and cancelling them.
   *
   * @example
   * ```ts
   * await chime.scheduled.cancel("break");
   * ```
   */
  scheduled;
  /**
   * The app icon badge: the last known count and its age, reading it and
   * writing it.
   *
   * @example
   * ```ts
   * await chime.badge.set(0);
   * ```
   */
  badge;

  /**
   * The application's own SDK handles, typed, once the runtime has acquired
   * them: `unavailable` before `start` and after `dispose`.
   *
   * @example
   * ```ts
   * if (chime.native.status === "available") {
   *   console.log(chime.native.adapter);
   * }
   * ```
   */
  get native() {
    return getNativeSnapshot(
      this.#options.adapter,
      this.#owner.opened && !this.#disposal.signal.aborted,
    );
  }

  /**
   * Acquires the adapter's native resources and resolves when it is ready,
   * or fails with `TIMEOUT` if it is not ready within 10 seconds. Calls in
   * flight join, and after a failure a new call tries again. After `dispose`
   * it resolves a `DISPOSED` failure. It reads the permission settings but
   * never prompts, and it does not register for push.
   *
   * A command made while `start` is in flight, such as `display` or
   * `permissions.request`, waits for it inside its own deadline: it runs once
   * startup succeeds, and fails with the startup's error code, without
   * touching the SDK, when startup fails. Before any `start` it fails with
   * `RUNTIME_NOT_STARTED`.
   *
   * @example
   * ```ts
   * const startup = await chime.start();
   *
   * if (startup.status === "failed") {
   *   console.log(startup.error.code);
   * }
   * ```
   */
  start = (): Promise<StartupReport> => {
    if (this.#disposal.signal.aborted) {
      return Promise.resolve(this.#fail("DISPOSED", "start"));
    }

    if (this.#starting !== null) {
      return this.#starting;
    }

    const deferred = createDeferred<StartupReport>();

    this.#starting = deferred.promise;
    this.#runStart().then(deferred.resolve).catch(noop);

    return deferred.promise;
  };

  /**
   * Registers the one handler for background pushes and background actions,
   * and acquires what it needs. Resolves `{ status: "registered" }`, or a
   * failure such as `UNSUPPORTED_OPERATION` when the adapter has no background
   * support. The handler's time ends at the notification's `expires` or after
   * 10 seconds, whichever comes first; stop when `context.signal` aborts. A
   * push or action already past its `expires` does not run it and raises an
   * `error` event with `EXPIRED`, and the SDK's report of the app's own local
   * notification is observed as `received` without running it. While none is
   * registered, a background action raises an `error` event with
   * `BACKGROUND_HANDLER_MISSING` beside its `interaction` event. Registering
   * the same function again returns the first result, and a different one
   * throws `BACKGROUND_HANDLER_CONFLICT`.
   *
   * @example
   * ```ts
   * await chime.registerBackgroundHandler(async (event, { signal }) => {
   *   if (event.kind === "received") {
   *     await sync(event.notification.data, signal);
   *   }
   * });
   * ```
   */
  registerBackgroundHandler = (
    handler: (
      event: BackgroundEvent<TSchema>,
      context: BackgroundContext,
    ) => void | Promise<void>,
  ): Promise<{ status: "registered" } | Failure> => {
    if (this.#disposal.signal.aborted) {
      return Promise.resolve(this.#fail("DISPOSED", "background.register"));
    }

    if (!this.operations.includes("background")) {
      return Promise.resolve(
        this.#fail("UNSUPPORTED_OPERATION", "background.register"),
      );
    }

    if (this.#background !== null) {
      if (this.#background.handler !== handler) {
        throw new ChimeError({
          code: "BACKGROUND_HANDLER_CONFLICT",
          operation: "background.register",
        });
      }

      return this.#background.promise;
    }

    const deferred = createDeferred<{ status: "registered" } | Failure>();

    this.#background = { handler, promise: deferred.promise };
    this.#ingress.register(handler);
    this.#attachBackground().then(deferred.resolve).catch(noop);

    return deferred.promise;
  };

  /**
   * Presents a local notification now. The request is validated, and the
   * permission checked, before the SDK is called: `id` is a string of 1 to 256
   * characters and `content` needs a non-empty `title` or `body`, or the call
   * fails with `INVALID_PAYLOAD`. It resolves a `SubmissionResult`:
   * `submitted` means the SDK accepted the call, not that anything is
   * visible; `failed` carries the error, such as `INVALID_PAYLOAD`,
   * `UNSUPPORTED_OPERATION`, `RUNTIME_NOT_STARTED` or `PERMISSION_REQUIRED`,
   * which means Chime read the permission as denied and never called the SDK;
   * and `unknown` means the call may have taken effect. Each call reads the
   * permission from the SDK first, joining a read already in flight, so a
   * change the person made in Settings is seen by the next command; N calls
   * one after another cost N reads. `permissions.get()` follows a read that
   * finds the settings changed and stays as it is, with no notification, when
   * it finds them as they were. Only a denial blocks, and it never waits for
   * an open prompt, so do not issue `display` or `schedule` while one is
   * open: await `permissions.request()` first. A permission not asked yet,
   * quiet, unknown or unreadable, a read still silent after 3 seconds, or an
   * adapter with no permission read, is submitted, and channel or Focus rules
   * are not checked. An invalid `options.timeout` rejects.
   *
   * @example
   * ```ts
   * const result = await chime.display({
   *   id: "break",
   *   type: "reminder",
   *   data: "break",
   *   content: { title: "Take a break" },
   * });
   * ```
   */
  display = (
    request: LocalNotificationRequest<TSchema>,
    options?: OperationOptions,
  ) => this.#operations.display(request, options);
  /**
   * Schedules a local notification to fire later. `trigger.at` is the instant
   * to fire, in epoch milliseconds like `Date.now()`, and it must be later than
   * the Chime's clock when the call is made and again just before the SDK is
   * called, or the call fails with `INVALID_TRIGGER`; so does anything that is
   * not a finite number, a `Date` included. It checks `id` and `content`
   * like `display`. Resolves a `SubmissionResult` like `display`, and a
   * permission read as denied fails it with `PERMISSION_REQUIRED` before the
   * SDK is called; `submitted` means the SDK accepted the schedule, not that
   * it will fire. The platform may batch or defer the delivery.
   *
   * @example
   * ```ts
   * const result = await chime.schedule({
   *   id: "break",
   *   type: "reminder",
   *   data: "break",
   *   content: { title: "Take a break" },
   *   trigger: { at: Date.now() + 60 * 60 * 1000 },
   * });
   * ```
   */
  schedule = (
    request: LocalNotificationRequest<TSchema> & {
      /**
       * When to fire.
       */
      trigger: {
        /**
         * The moment to fire, in epoch milliseconds. It must be in the future.
         */
        at: number;
      };
    },
    options?: OperationOptions,
  ) => this.#operations.schedule(request, options);

  /**
   * Ends the Chime for good. It releases what `start` acquired, stops
   * following `execution`, abandons a running consumer attempt and closes
   * every observable and event stream. Calling it again does nothing, and
   * later calls resolve a `DISPOSED` failure.
   *
   * @example
   * ```ts
   * chime.dispose();
   * ```
   */
  dispose = (): void => {
    if (this.#disposal.signal.aborted) {
      return;
    }

    this.#disposal.abort();

    try {
      this.#executionCleanup?.();
    } catch {
      this.#report("execution.cleanup-failed");
    }

    this.#executionCleanup = null;
    this.#ingress.close();
    this.#interaction.dispose();
    this.#owner.close();
    this.#permissions.close();
    this.#push.close();
    this.#operations.dispose();
    this.#badge.close();
    this.#setStatus({ state: "disposed", error: null });
    this.#status.close();
    this.#diagnostics.close();
  };

  #report = (code: DiagnosticCode): void => {
    this.#diagnostics.record(code);
  };

  #reportNativeError = (error: unknown, operation: string): void => {
    if (error instanceof ChimeError) {
      return;
    }

    try {
      this.#options.onNativeError?.(error, { operation });
    } catch {
      this.#report("observer.failed");
    }
  };

  #setStatus(status: RuntimeStatus) {
    this.#status.set(Object.freeze(status));
  }

  #fail(code: ChimeErrorCode, operation: string): Failure {
    return { status: "failed", error: new ChimeError({ code, operation }) };
  }

  #guard = () => {
    if (this.#disposal.signal.aborted) {
      return new ChimeError({ code: "DISPOSED", operation: "runtime" });
    }

    const { state } = this.#status.get();

    if (state !== "active" && state !== "starting") {
      return new ChimeError({
        code: "RUNTIME_NOT_STARTED",
        operation: "runtime",
      });
    }

    return null;
  };

  #awaitStart = (): Promise<ChimeError | null> | null => {
    const startup = this.#starting;

    if (startup === null || this.#status.get().state !== "starting") {
      return null;
    }

    return startup.then((report) => {
      if (report.status === "failed") {
        return report.error;
      }

      return null;
    });
  };

  #presentationGuard = () => {
    if (this.#owner.opened) {
      return null;
    }

    return new ChimeError({
      code: "RUNTIME_NOT_STARTED",
      operation: "presentation",
    });
  };

  #ports = (): NativePorts | undefined => this.#owner.connection()?.ports;

  #permissionPort = () => this.#ports()?.permissions;

  #pushPort = () => this.#owner.connection()?.ports.push;

  #open = () => {
    const { execution } = this.#options;

    if (this.#executionCleanup === null && execution !== undefined) {
      const current = execution.get();

      this.#execution = Object.freeze({ ...current });
      this.#ingress.setExecution(current);
      this.#executionCleanup = execution.subscribe(() =>
        this.#follow(execution.get()),
      );
    }

    this.#owner.open();
  };

  #follow(next: ExecutionContext) {
    const { visibility } = this.#execution;

    const resumed =
      next.visibility === "active" &&
      (visibility === "inactive" || visibility === "background");

    this.#execution = Object.freeze({ ...next });
    this.#ingress.setExecution(next);
    this.#readOpened();

    if (resumed) {
      this.#permissions.reread().catch(noop);
    }
  }

  async #runStart(): Promise<StartupReport> {
    this.#setStatus({ state: "starting", error: null });

    if (this.#disposal.signal.aborted) {
      return this.#fail("DISPOSED", "start");
    }

    const ready = await waitFor(
      () => {
        // Inside the thunk, so a throw from the claim or the adapter becomes the start failure.
        this.#acquisition.hold("startup");
        this.#captureInitial().catch(noop);

        return this.#owner.ready();
      },
      {},
      "start",
      "not-started",
      this.#disposal.signal,
    );

    if (ready.status === "failed") {
      return this.#failStartup(ready.error);
    }

    this.#setStatus({ state: "active", error: null });

    if (this.#disposal.signal.aborted) {
      return this.#fail("DISPOSED", "start");
    }

    this.#ingress.open();
    this.#permissions.refresh().catch(noop);

    return { status: "active" };
  }

  async #attachBackground(): Promise<{ status: "registered" } | Failure> {
    const ready = await waitFor(
      () => {
        this.#acquisition.hold("background");

        return Promise.all([this.#owner.ready(), this.#owner.background()]);
      },
      {},
      "background.register",
      "not-started",
      this.#disposal.signal,
    );

    if (ready.status === "failed") {
      return this.#failBackground(ready.error);
    }

    return { status: "registered" };
  }

  #failStartup(error: ChimeError): Failure {
    this.#starting = null;
    this.#acquisition.release("startup");

    // Whoever hears that a cleanup failed may have started again, and the status is of that start.
    if (!this.#disposal.signal.aborted && this.#starting === null) {
      this.#setStatus({ state: "failed", error });
    }

    return { status: "failed", error };
  }

  #failBackground(error: ChimeError): Failure {
    this.#background = null;
    this.#ingress.unregister();
    this.#acquisition.release("background");

    return { status: "failed", error };
  }

  async #captureInitial() {
    const connection = this.#owner.connection();
    const initial = connection?.ports.initial;

    if (
      connection === undefined ||
      initial === undefined ||
      this.#initial.has(connection)
    ) {
      return;
    }

    this.#initial.add(connection);
    await this.#readInitial(initial);
  }

  async #readInitial(initial: NonNullable<NativePorts["initial"]>) {
    const isBehind = isAway(this.#execution);
    const openings = this.#openings;

    const result = await waitFor(
      () =>
        initial().then((press) => {
          if (press !== null) {
            this.#admitInitial(press);

            return;
          }

          // A read that began in front meanwhile has asked for that press already.
          this.#unopened = isBehind && openings === this.#openings;
          this.#readOpened();
        }),
      {},
      "initial",
      "not-started",
      this.#disposal.signal,
    );

    if (result.status === "failed") {
      this.#report("initial.failed");
    }
  }

  // A push can start the JavaScript while the app is behind, before anybody has opened it. Not every SDK tells a listener about the press that then does, so it is read once more.
  #readOpened() {
    if (
      !this.#unopened ||
      isAway(this.#execution) ||
      this.#execution.visibility !== "active"
    ) {
      return;
    }

    this.#unopened = false;
    this.#openings += 1;

    const initial = this.#owner.connection()?.ports.initial;

    if (initial !== undefined) {
      this.#readInitial(initial).catch(noop);
    }
  }

  // An SDK can hand the press out only once, so it is taken however late it comes, also when the start that asked for it has failed.
  #admitInitial(press: NativeInteraction) {
    if (this.#disposal.signal.aborted) {
      return;
    }

    this.#ingress.interaction(this.#options.adapter.descriptor.id, press);
  }

  #sink = (): AdapterSink => {
    const generation = this.#acquisition.generation;
    const { adapter } = this.#options;
    const { id } = adapter.descriptor;

    const current = () =>
      generation === this.#acquisition.generation &&
      !this.#disposal.signal.aborted;

    return {
      foreground: (event) => {
        if (!current()) {
          return "suppress-original";
        }

        return this.#ingress.receive(id, event);
      },
      interaction: (event) => {
        if (current()) {
          this.#ingress.interaction(id, event);
        }
      },
      background: async (event) => {
        // A press is never for the handler alone, so it is taken although none is registered.
        if (!current() || (this.#background === null && !("kind" in event))) {
          return;
        }

        return this.#ingress.background(id, event);
      },
      registration: (state) => {
        if (current()) {
          this.#push.update(getTypedRegistration(adapter, state));
        }
      },
      error: (error) => {
        if (current()) {
          this.#ingress.events.emit("error", { error });
        }
      },
    };
  };

  #read = async <TValue>(
    operation: Operation,
    read: () => Promise<TValue> | undefined,
  ): Promise<{ status: "ready"; value: TValue } | Failure> => {
    const waiting = this.#awaitStart();
    const failure = this.#guard() ?? (waiting === null ? null : await waiting);

    if (failure !== null) {
      return { status: "failed", error: failure };
    }

    const result = await waitFor(
      () => {
        const pending = read();

        if (pending === undefined) {
          throw new ChimeError({ code: "UNSUPPORTED_OPERATION", operation });
        }

        return pending;
      },
      {},
      operation,
      "unknown",
      this.#disposal.signal,
    );

    if (result.status === "failed") {
      return result;
    }

    return { status: "ready", value: result.value };
  };
}
