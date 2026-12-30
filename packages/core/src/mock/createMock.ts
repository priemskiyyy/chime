import type { AdapterSink } from "src/types/AdapterSink";
import type { ForegroundResolution } from "src/types/ForegroundResolution";
import type { JsonValue } from "src/types/JsonValue";
import type { MockAction } from "src/types/MockAction";
import type { MockDelivery } from "src/types/MockDelivery";
import type { MockEndpoint } from "src/types/MockEndpoint";
import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NativeResult } from "src/types/NativeResult";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationRef } from "src/types/NotificationRef";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { PermissionOptions } from "src/types/PermissionOptions";
import type { PermissionState } from "src/types/PermissionState";
import type { RegistrationState } from "src/types/RegistrationState";
import { ChimeError } from "src/utils/ChimeError";
import { createRuntimeId } from "src/utils/common/createRuntimeId";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { encodeEnvelope } from "src/utils/protocol/encodeEnvelope";

type MockAuthorization = Extract<
  PermissionState["authorization"],
  "authorized" | "denied" | "not-determined" | "provisional"
>;

export const createMock = <
  TSchema extends NotificationSchema = Record<never, never>,
>(
  options: { schema?: TSchema } = {},
) => {
  const { schema } = options;
  const sinks: AdapterSink<MockEndpoint>[] = [];
  const rawSinks: AdapterSink<MockEndpoint>[] = [];
  const displayed = new Map<string, NotificationRef>();
  const scheduled = new Map<string, NativeNotificationRequest>();
  const submissions: NativeNotificationRequest[] = [];
  // An SDK never repeats an id, and an application may have stored the ones of its last launch.
  const run = createRuntimeId();
  let sequence = 0;
  let authorization: MockAuthorization = "authorized";
  let choice: "authorized" | "denied" = "authorized";

  const nextId = (prefix: string) => {
    sequence += 1;

    return `${prefix}-${run}-${sequence}`;
  };

  const getPermission = (): PermissionState => {
    const setting =
      authorization === "authorized" || authorization === "provisional"
        ? "enabled"
        : "disabled";

    return {
      authorization,
      canAsk: authorization === "not-determined" ? "yes" : "no",
      settings: { alert: setting, sound: setting, badge: setting },
    };
  };

  const calls = {
    acquire: 0,
    dispose: 0,
    permission: 0,
    registration: 0,
    background: 0,
  };

  const controls = {
    ready: () => Promise.resolve(),
    initial: (): Promise<NativeInteraction | null> => Promise.resolve(null),
    permission: (options?: PermissionOptions): Promise<PermissionState> => {
      if (options !== undefined && authorization === "not-determined") {
        authorization = choice;
      }

      return Promise.resolve(getPermission());
    },
    registration: (): Promise<RegistrationState<MockEndpoint>> =>
      Promise.resolve({
        endpoints: [
          { provider: "mock", kind: "mock-token", value: "test-token" },
        ],
        freshness: "current",
        subscription: "not-applicable",
      }),
    display: (
      request: NativeNotificationRequest,
    ): Promise<NativeResult<NotificationRef>> =>
      Promise.resolve({ status: "accepted", value: request.ref }),
    acquire: (_sink: AdapterSink<MockEndpoint>): void => {},
  };

  let badge = 0;

  const guardedAdapter = createNotificationAdapter<
    { calls: typeof calls },
    MockEndpoint,
    object
  >({
    native: { calls },
    descriptor: {
      id: "mock",
      operations: [
        "permission.read",
        "permission.request",
        "settings.open",
        "push.register",
        "push.refresh",
        "display",
        "schedule",
        "displayed.list",
        "displayed.dismiss",
        "scheduled.list",
        "scheduled.cancel",
        "badge.read",
        "badge.set",
        "background",
      ],
      resources: [{ key: calls, name: "notifications" }],
      actions: { foreground: true, background: true, text: true },
    },
    acquire: (context) => {
      calls.acquire += 1;
      sinks.push(context.sink);
      context.cleanup(() => {
        calls.dispose += 1;
      });

      controls.acquire(context.sink);

      return {
        ready: controls.ready(),
        background: () => {
          calls.background += 1;

          return Promise.resolve();
        },
        ports: {
          initial: () => controls.initial(),
          permissions: {
            read: () => controls.permission(),
            request: (options) => {
              calls.permission += 1;

              return controls.permission(options);
            },
            settings: () => Promise.resolve(),
          },
          push: {
            register: () => {
              calls.registration += 1;

              return controls.registration();
            },
            refresh: () => controls.registration(),
          },
          display: async (request) => {
            submissions.push(request);

            const result = await controls.display(request);

            if (result.status === "accepted") {
              displayed.set(request.ref.id, result.value);
            }

            return result;
          },
          schedule: (request) => {
            submissions.push(request);
            scheduled.set(request.ref.id, request);

            return Promise.resolve({ status: "accepted", value: request.ref });
          },
          displayed: {
            list: () =>
              Promise.resolve({
                refs: [...displayed.values()],
                completeness: "complete",
              }),
            dismiss: (ref) => {
              displayed.delete(ref.id);

              return Promise.resolve({ status: "accepted", value: undefined });
            },
          },
          scheduled: {
            list: () =>
              Promise.resolve({
                refs: [...scheduled.values()].map(({ ref }) => ref),
                completeness: "complete",
              }),
            cancel: (ref) => {
              scheduled.delete(ref.id);

              return Promise.resolve({ status: "accepted", value: undefined });
            },
          },
          badge: {
            read: () => Promise.resolve(badge),
            set: (value) => {
              badge = value;

              return Promise.resolve({ status: "accepted", value: undefined });
            },
          },
        },
      };
    },
  });

  const adapter: typeof guardedAdapter = {
    ...guardedAdapter,
    acquire: (context) => {
      rawSinks.push(context.sink);

      return guardedAdapter.acquire(context);
    },
  };

  const latest = (operation: string) => {
    const sink = sinks.at(-1);

    if (sink === undefined) {
      throw new ChimeError({ code: "RUNTIME_NOT_STARTED", operation });
    }

    return sink;
  };

  const encode = (request: { type: string; data: JsonValue }) => {
    if (schema === undefined) {
      throw new ChimeError({
        code: "INVALID_CONFIGURATION",
        operation: "mock.encode",
        message:
          "createMockAdapter needs a schema to simulate a notification by type and data.",
      });
    }

    const result = encodeEnvelope<NotificationSchema>(schema, {
      type: request.type,
      data: request.data,
      event: { id: nextId("mock-event") },
    });

    if (result.status === "invalid") {
      throw result.error;
    }

    return result.value;
  };

  const observe = (
    payload: string,
    content: NotificationContent | undefined,
    presentation: NativeObservation["presentation"] = "provider-controlled",
  ): NativeObservation => ({
    payload,
    content: { ...content },
    native: {},
    ref: null,
    origin: "remote",
    occurrence: { id: nextId("mock-occurrence"), confidence: "native" },
    provenance: "live",
    presentation,
    expires: null,
  });

  const receive = (
    event: NativeObservation | MockDelivery<TSchema>,
  ): ForegroundResolution => {
    if ("type" in event) {
      return latest("mock.receive").foreground(
        observe(encode(event), event.content, event.presentation),
      );
    }

    return latest("mock.receive").foreground(event);
  };

  const fire = (target: string | NotificationRef): ForegroundResolution => {
    const sink = latest("mock.fire");
    const id = typeof target === "string" ? target : target.id;
    const request = scheduled.get(id);

    if (request === undefined) {
      throw new ChimeError({ code: "NOT_CURRENT", operation: "mock.fire" });
    }

    scheduled.delete(id);

    const resolution = sink.foreground({
      ...observe(request.envelope, request.content),
      ref: request.ref,
      origin: "local",
      occurrence: {
        id: nextId("mock-occurrence"),
        confidence: "correlated",
      },
    });

    if (resolution !== "suppress-original") {
      displayed.set(id, request.ref);
    }

    return resolution;
  };

  return {
    /**
     * The adapter to hand to `new Chime`. Its fake SDK answers every
     * operation at once.
     */
    adapter,
    /**
     * What reached the fake SDK. `permission` counts the permission requests
     * the application made, which show a prompt only while the permission is
     * `not-determined`; reads are never counted.
     */
    calls,
    /**
     * The fake SDK's answers, as functions a test can replace: `ready`,
     * `initial`, `permission`, `registration`, `display` and `acquire`. A test
     * replaces one to hold, delay or fail that SDK call; the defaults answer at
     * once.
     *
     * @example
     * ```ts
     * mock.controls.ready = () => Promise.reject(new Error("setup failed"));
     * ```
     */
    controls,
    /**
     * The person's permission choice. It starts `authorized`, so a test needs
     * no setup, and `controls.permission` stays the low-level override.
     */
    permission: {
      /**
       * Changes what the next read returns, as if the person used the
       * system settings. The application learns of it when it reads again.
       */
      set: (value: MockAuthorization): void => {
        authorization = value;
      },
      /**
       * Sets what the person answers at the next prompt, `authorized` by
       * default. A request is answered only while the permission is
       * `not-determined`; after a denial the OS shows no prompt, and
       * `canAsk` stays `no`.
       */
      answer: (value: "authorized" | "denied"): void => {
        choice = value;
      },
    },
    /**
     * Every notification the fake SDK was asked to show or schedule, in order,
     * exactly as the SDK received it. A test reads it to check what Chime sent.
     */
    submissions,
    /**
     * The sinks exactly as each start handed them to the adapter, without the
     * adapter's own guard. `receive` and the other deliveries use the guarded
     * sink, which drops a callback after dispose. A test delivers through
     * `raw.sinks` to prove the core ignores a late or stale callback anyway.
     */
    raw: { sinks: rawSinks },
    /**
     * Delivers a push to the started Chime as the foreground, and returns
     * what the `foreground` policy decided. A test uses it to simulate a
     * notification arriving while the app is open. It takes `{ type, data }`
     * typed by the schema, or a hand-built `NativeObservation`. This and
     * every delivery below throw `RUNTIME_NOT_STARTED` until the Chime has
     * started.
     */
    receive,
    /**
     * Simulates the person pressing a notification of the schema, which
     * reaches the Chime as a `press` interaction. Absent without a schema.
     */
    press: (request: MockDelivery<TSchema>) => {
      latest("mock.press").interaction({
        ...observe(encode(request), request.content, request.presentation),
        kind: "press",
        action: null,
        input: undefined,
      });
    },
    /**
     * Simulates the person pressing one of a notification's buttons, with the
     * reply `input` when the action takes one. Absent without a schema.
     */
    act: (request: MockAction<TSchema>) => {
      latest("mock.act").interaction({
        ...observe(encode(request), request.content),
        kind: "action",
        action: request.action,
        input: request.input,
      });
    },
    /**
     * Fires a scheduled notification as if its time had come: it leaves the
     * scheduled list and reaches the Chime as the application's own
     * foreground notification, and the `foreground` policy is not asked. It
     * returns what the Chime decided, and throws `NOT_CURRENT` for an id that
     * is not scheduled. A test uses it to follow a `schedule` call through.
     */
    fire,
    /**
     * Delivers a hand-built `NativeInteraction` as it happened in the visible
     * app. A test uses it for what `press` and `act` cannot say, such as a
     * dismissal or an exact occurrence.
     */
    interaction: (event: NativeInteraction) =>
      latest("mock.interaction").interaction(event),
    /**
     * Delivers a hand-built `NativeObservation` as the foreground, and returns
     * the decision. A test uses it to set fields `receive` fills in itself,
     * such as `occurrence`, `presentation` or `expires`.
     */
    foreground: (event: NativeObservation) =>
      latest("mock.foreground").foreground(event),
    /**
     * Delivers a hand-built observation or interaction as a headless callback,
     * and resolves when the background handler is done. A test uses it with
     * `registerBackgroundHandler`.
     */
    background: (event: NativeObservation | NativeInteraction) =>
      latest("mock.background").background(event),
    /**
     * Reports a registration change as the SDK would, such as a rotated token.
     * A test uses it to check `push.get()` and the `registrationChanged`
     * event.
     */
    rotate: (state: RegistrationState<MockEndpoint>) =>
      latest("mock.rotate").registration(state),
  };
};
