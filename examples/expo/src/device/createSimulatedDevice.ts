import { ChimeError } from "@priemskiyyy/chime";
import type {
  ExecutionContext,
  NativeDefinitions,
  NativeNotificationRequest,
  NativeObservation,
  NativeResult,
  NotificationRef,
  RegistrationState,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import type { MockEndpoint } from "@priemskiyyy/chime/mock";
import { encodeEnvelope } from "@priemskiyyy/chime/protocol";
import { relaySchema } from "src/chime/constants/relaySchema";
import type { Delivery } from "src/device/types/Delivery";
import type { DeviceState } from "src/device/types/DeviceState";
import type { PresentedNotification } from "src/device/types/PresentedNotification";
import type { PushPreset } from "src/device/types/PushPreset";
import type { Tone } from "src/types/Tone";
import { createValueStore } from "src/utils/createValueStore";
import { settle } from "src/utils/settle";
import { match } from "ts-pattern";

const BANNER_DURATION = 8_000;

/**
 * A phone for the places that have none: the browser, and the tests. It is
 * Chime's mock adapter with an OS around them: permission, banners,
 * scheduled delivery and pushes. A banner button is a runtime string and a
 * push may carry no Chime data, so the OS reports through the mock's raw
 * `foreground` and `interaction`, not the typed `receive`, `press` and `act`.
 * It is a test double, not evidence of how a real device behaves: without
 * permission it accepts a display and shows nothing, as the OS does behind Expo.
 */
export const createSimulatedDevice = ({
  log,
}: {
  log: (line: string, tone: Tone) => void;
}) => {
  const mock = createMockAdapter();

  mock.permission.set("not-determined");

  const state = createValueStore<DeviceState>({ display: "works", token: 1 });

  const execution = createValueStore<ExecutionContext>({
    phase: "foreground",
    interaction: "available",
  });

  const banner = createValueStore<PresentedNotification | null>(null);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  let sequence = 0;
  let definitions: NativeDefinitions | null = null;
  let dismissal: ReturnType<typeof setTimeout> | null = null;

  const getNextId = () => {
    sequence += 1;

    return sequence;
  };

  const update = (patch: Partial<DeviceState>) => {
    state.set({ ...state.get(), ...patch });
  };

  const isAllowed = async () =>
    (await mock.controls.permission()).authorization === "authorized";

  const getRegistration = (): RegistrationState<MockEndpoint> => ({
    endpoints: [
      {
        provider: "mock",
        kind: "mock-token",
        value: `simulated-token-${String(state.get().token).padStart(4, "0")}`,
      },
    ],
    freshness: "current",
    subscription: "not-applicable",
  });

  const getRefusal = (operation: string) => {
    if (state.get().display !== "fails") {
      return null;
    }

    return new ChimeError({
      code: "NATIVE_REJECTION",
      operation,
      outcome: "rejected",
    });
  };

  const observe = (
    {
      payload,
      content,
      ref,
      origin,
    }: Omit<PresentedNotification, "id" | "actions">,
    occurrence: NonNullable<NativeObservation["occurrence"]>,
  ): NativeObservation => ({
    payload,
    content: { ...content },
    native: {},
    ref,
    origin,
    occurrence,
    provenance: "live",
    presentation: "provider-controlled",
    expires: null,
  });

  const show = (presented: Omit<PresentedNotification, "id">) => {
    const id = getNextId();

    if (dismissal !== null) {
      clearTimeout(dismissal);
    }

    banner.set({ ...presented, id });
    dismissal = setTimeout(() => {
      if (banner.get()?.id === id) {
        banner.set(null);
      }
    }, BANNER_DURATION);
  };

  // A local notification of Chime's own: while the app is in front the OS asks its foreground handler first, which always permits the app's own echo.
  const present = async (request: NativeNotificationRequest) => {
    if (!(await isAllowed())) {
      log("The OS took it and showed nothing: not allowed", "warning");

      return;
    }

    const presented = {
      origin: "local",
      ref: request.ref,
      payload: request.envelope,
      content: request.content,
      actions: request.actions,
    } satisfies Omit<PresentedNotification, "id">;

    const resolution =
      execution.get().phase === "foreground"
        ? mock.foreground(
            observe(presented, {
              id: `local-${getNextId()}`,
              confidence: "correlated",
            }),
          )
        : "permit-original";

    if (resolution === "permit-original") {
      show(presented);
    }
  };

  const take = (line: string) => {
    const shown = banner.get();

    if (shown === null) {
      return null;
    }

    banner.set(null);
    log(line, "accent");

    return observe(shown, {
      id: `response-${getNextId()}`,
      confidence: "heuristic",
    });
  };

  const disarm = (id: string) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
  };

  mock.controls.registration = async () => getRegistration();

  mock.controls.display = async (
    request,
  ): Promise<NativeResult<NotificationRef>> => {
    const refusal = getRefusal("device.display");

    if (refusal !== null) {
      log(`The OS refused to present: ${refusal.code}`, "danger");

      return { status: "rejected", error: refusal };
    }

    await present(request);

    return { status: "accepted", value: request.ref };
  };

  // The mock's `fire` always asks the app's foreground handler, so it cannot deliver a notification that comes due while the app is behind. The OS cancels the schedule and presents the display instead, which handles both.
  const adapter: typeof mock.adapter = {
    ...mock.adapter,
    acquire: (context) => {
      definitions = context.definitions;

      const connection = mock.adapter.acquire(context);
      const { display, schedule, scheduled } = connection.ports;

      if (
        display === undefined ||
        schedule === undefined ||
        scheduled === undefined
      ) {
        return connection;
      }

      return {
        ...connection,
        ports: {
          ...connection.ports,
          schedule: async (request, trigger) => {
            const refusal = getRefusal("device.schedule");

            if (refusal !== null) {
              log(`The OS refused to schedule: ${refusal.code}`, "danger");

              return { status: "rejected", error: refusal };
            }

            const result = await schedule(request, trigger);

            if (result.status !== "accepted") {
              return result;
            }

            disarm(request.ref.id);
            timers.set(
              request.ref.id,
              setTimeout(
                () => {
                  timers.delete(request.ref.id);
                  settle(
                    scheduled.cancel(request.ref).then(() => display(request)),
                  );
                },
                Math.max(0, trigger.at - Date.now()),
              ),
            );

            return result;
          },
          scheduled: {
            ...scheduled,
            cancel: (ref) => {
              disarm(ref.id);

              return scheduled.cancel(ref);
            },
          },
        },
      };
    },
  };

  return {
    adapter,
    execution: { get: execution.get, subscribe: execution.subscribe },
    state: { get: state.get, subscribe: state.subscribe },
    banner: { get: banner.get, subscribe: banner.subscribe },
    /** A push reaches the phone: the OS decides, and the app's foreground policy is asked only while the app is in front. */
    deliver: async (preset: PushPreset): Promise<Delivery> => {
      if (!(await isAllowed())) {
        log("The OS dropped a push: notifications are not allowed", "warning");

        return "dropped";
      }

      const request = preset.createRequest({ id: `push-${getNextId()}` });

      const encoded =
        request === null ? null : encodeEnvelope(relaySchema, request);

      if (encoded?.status === "invalid") {
        throw encoded.error;
      }

      const presented = {
        origin: "remote",
        ref: null,
        payload: encoded?.value,
        content: preset.content,
        actions: definitions?.get(request?.type ?? "")?.actions ?? [],
      } satisfies Omit<PresentedNotification, "id">;

      if (execution.get().phase !== "foreground") {
        show(presented);
        log(
          "The OS showed a push while the app was behind; the app was not told",
          "neutral",
        );

        return "background";
      }

      const resolution = mock.foreground(
        observe(presented, {
          id: `remote-${getNextId()}`,
          confidence: "native",
        }),
      );

      if (resolution === "permit-original") {
        show(presented);

        return "shown";
      }

      log(
        "The OS showed nothing: the app's foreground handler said no",
        "neutral",
      );

      return match(resolution)
        .with("delegate-original", (): Delivery => "unrecognized")
        .with("suppress-original", (): Delivery => "kept")
        .exhaustive();
    },
    press: () => {
      const observation = take("The person tapped the notification");

      if (observation === null) {
        return;
      }

      mock.interaction({
        ...observation,
        kind: "press",
        action: null,
        input: undefined,
      });
    },
    act: (action: string, input: string | undefined) => {
      const observation = take(`The person used the ${action} button`);

      if (observation === null) {
        return;
      }

      mock.interaction({ ...observation, kind: "action", action, input });
    },
    dismissBanner: () => {
      banner.set(null);
    },
    setBackground: (background: boolean) => {
      execution.set(
        background
          ? { phase: "background", interaction: "unavailable" }
          : { phase: "foreground", interaction: "available" },
      );
      log(
        background
          ? "The app went to the background"
          : "The app came to the front",
        "neutral",
      );
    },
    /** The person turns notifications off in Settings, or back on. The app learns only when it reads the permission again. */
    setDenied: (denied: boolean) => {
      mock.permission.set(denied ? "denied" : "authorized");
      log(
        denied
          ? "Settings: notifications were turned off"
          : "Settings: notifications were turned back on",
        denied ? "warning" : "neutral",
      );
    },
    setDisplayFails: (fails: boolean) => {
      update({ display: fails ? "fails" : "works" });
      log(
        fails
          ? "The OS now fails every display and schedule"
          : "The OS displays and schedules again",
        fails ? "warning" : "neutral",
      );
    },
    /** The provider issues a new token while the app runs. */
    rotateToken: () => {
      update({ token: state.get().token + 1 });
      log("The provider rotated the push token", "accent");

      if (mock.calls.acquire > 0) {
        mock.rotate(getRegistration());
      }
    },
    dispose: () => {
      if (dismissal !== null) {
        clearTimeout(dismissal);
      }

      for (const timer of timers.values()) {
        clearTimeout(timer);
      }

      timers.clear();
    },
  };
};
