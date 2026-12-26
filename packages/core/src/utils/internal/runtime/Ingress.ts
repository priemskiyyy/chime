import { decodeEnvelope } from "src/utils/protocol/decodeEnvelope";
import type { ChimeEvents } from "src/types/ChimeEvents";
import type { ChimeOptions } from "src/types/ChimeOptions";
import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { DecodeResult } from "src/types/DecodeResult";
import type { ExecutionContext } from "src/types/ExecutionContext";
import type { ForegroundInteractionOf } from "src/types/ForegroundInteractionOf";
import type { ForegroundResolution } from "src/types/ForegroundResolution";
import type { InteractionOf } from "src/types/InteractionOf";
import type { NativeEventOf } from "src/types/NativeEventOf";
import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { OperationOptions } from "src/types/OperationOptions";
import type { PushEndpoint } from "src/types/PushEndpoint";
import type { SubmissionResult } from "src/types/SubmissionResult";
import type { WireEnvelope } from "src/types/WireEnvelope";
import type { InteractionAdmission } from "src/types/internal/InteractionAdmission";
import { createRuntimeId } from "src/utils/common/createRuntimeId";
import { EventBus } from "src/utils/common/EventBus";
import { hasText } from "src/utils/common/hasText";
import { isExpired } from "src/utils/common/isExpired";
import { noop } from "src/utils/common/noop";
import {
  INTERACTION_AGE,
  MAX_BACKGROUND_TIMEOUT,
} from "src/utils/constants/limits";
import { getTypedObservation } from "src/utils/internal/adapters/getTypedObservation";
import type { InteractionCoordinator } from "src/utils/internal/interactions/InteractionCoordinator";
import { createNotificationRef } from "src/utils/internal/operations/createNotificationRef";
import { BackgroundRunner } from "src/utils/internal/runtime/BackgroundRunner";
import { decideForeground } from "src/utils/internal/runtime/decideForeground";
import { failPresentation } from "src/utils/internal/runtime/failPresentation";
import { isControlled } from "src/utils/internal/runtime/isControlled";
import { isOwnLocal } from "src/utils/internal/runtime/isOwnLocal";
import { OccurrenceLedger } from "src/utils/internal/runtime/OccurrenceLedger";
import { getBackgroundAction } from "src/utils/internal/schema/getBackgroundAction";
import { getForegroundInteraction } from "src/utils/internal/schema/getForegroundInteraction";
import { getInteraction } from "src/utils/internal/schema/getInteraction";
import { getObservedNotification } from "src/utils/internal/schema/getObservedNotification";

const HEADLESS: ExecutionContext = Object.freeze({
  runtime: "headless",
  visibility: "unknown",
});

const isAway = (execution: ExecutionContext) =>
  execution.runtime === "headless" || execution.visibility === "background";

export class Ingress<
  TSchema extends NotificationSchema,
  TEndpoint extends PushEndpoint,
  TAdapter extends NotificationAdapter,
> {
  #options;
  #occurrences = new OccurrenceLedger();
  #sequence = 0;
  #runtime = createRuntimeId();
  #runner;
  #execution: ExecutionContext = Object.freeze({
    runtime: "unknown",
    visibility: "unknown",
  });
  #opened = false;
  #events;

  constructor(options: {
    schema: TSchema;
    adapter: TAdapter;
    namespace: string;
    displayOwner: string | null;
    now: () => number;
    interactions: InteractionCoordinator<ForegroundInteractionOf<TSchema>>;
    foreground: ChimeOptions<TSchema, TAdapter>["foreground"];
    present: (
      request: Omit<NativeNotificationRequest, "actions">,
      options: OperationOptions & { timeout: number },
    ) => Promise<SubmissionResult>;
    report: (code: DiagnosticCode) => void;
  }) {
    this.#options = options;
    this.#events = new EventBus<
      ChimeEvents<TSchema, TEndpoint, NativeEventOf<TAdapter>>
    >(() => options.report("observer.failed"));
    this.#runner = new BackgroundRunner<TSchema>({
      now: options.now,
      present: (observation, envelope, content, present) =>
        this.#present(observation, envelope, content, present),
      fail: (error) => {
        this.#events.emit("error", { error });
      },
    });
    this.register = this.#runner.register;
    this.unregister = this.#runner.unregister;
  }

  register;
  unregister;

  get events() {
    return this.#events;
  }

  open = () => {
    this.#opened = true;
    this.#apply();
  };

  setExecution = (execution: ExecutionContext) => {
    this.#execution = Object.freeze({ ...execution });
    this.#apply();
  };

  receive = (owner: string, event: NativeObservation) =>
    this.#receive(owner, event, this.#decode(event), true);

  interaction = (owner: string, event: NativeInteraction) => {
    this.#handleInteraction(owner, event).catch(noop);
  };

  background = async (
    owner: string,
    event: NativeObservation | NativeInteraction,
  ) => {
    if ("kind" in event) {
      await this.#handleInteraction(owner, event);

      return;
    }

    if (
      !this.#occurrences.accept(owner, "background", event, this.#options.now())
    ) {
      return;
    }

    const decoded = this.#decode(event);

    this.#receive(owner, event, decoded, false);

    if (decoded.status !== "valid" || isOwnLocal(event)) {
      return;
    }

    await this.#runner.run(
      { kind: "received", notification: decoded.notification },
      event,
      decoded.envelope,
      this.#idempotency(owner, event, "received", null),
    );
  };

  close = () => {
    this.#opened = false;
    this.#runner.close();
    this.#occurrences.clear();
    this.#events.close();
  };

  #apply() {
    if (!this.#opened || isAway(this.#execution)) {
      this.#options.interactions.enable("abandoned");

      return;
    }

    if (this.#execution.visibility === "inactive") {
      this.#options.interactions.enable("held");

      return;
    }

    this.#options.interactions.enable("open");
  }

  #createId(prefix: string) {
    this.#sequence += 1;

    return `${prefix}-${this.#runtime}-${this.#sequence}`;
  }

  #decode(event: NativeObservation) {
    const decoded = decodeEnvelope(this.#options.schema, event.payload);

    if (decoded.status !== "valid") {
      return decoded;
    }

    return {
      ...decoded,
      notification: getObservedNotification(decoded.notification, event),
    };
  }

  #emitUndecodable(
    decoded: Exclude<DecodeResult<unknown>, { status: "valid" }>,
  ) {
    if (decoded.status === "invalid") {
      this.#events.emit("invalid", { error: decoded.error });

      return;
    }

    this.#events.emit("unrecognized", { reason: decoded.reason });
  }

  #receive(
    owner: string,
    event: NativeObservation,
    decoded: DecodeResult<NotificationOf<TSchema>>,
    control: boolean,
  ): ForegroundResolution {
    if (decoded.status !== "valid") {
      this.#emitUndecodable(decoded);

      if (decoded.status === "invalid" && isControlled(event.presentation)) {
        return "suppress-original";
      }

      return "delegate-original";
    }

    const first = this.#occurrences.accept(
      owner,
      "received",
      event,
      this.#options.now(),
    );

    if (!first) {
      const settled = this.#repeat(owner, event, control);

      if (settled !== null) {
        return settled;
      }
    }

    const { resolution, content } = decideForeground(
      { notification: decoded.notification, event, control },
      {
        foreground: this.#options.foreground,
        execution: this.#execution,
        now: this.#options.now,
        report: this.#options.report,
      },
    );

    this.#occurrences.resolve(
      owner,
      "received",
      event,
      control ? resolution : "headless",
    );

    if (
      resolution === "permit-original" &&
      event.presentation === "application-controlled" &&
      !isOwnLocal(event)
    ) {
      this.#present(event, decoded.envelope, content)
        .then((result) => {
          if (result.status === "failed") {
            this.#options.report("presentation.failed");
          }
        })
        .catch(noop);
    }

    if (first) {
      this.#events.emit("received", {
        notification: decoded.notification,
        native: getTypedObservation(this.#options.adapter, event).native,
        execution: control ? this.#execution : HEADLESS,
        origin: event.origin,
      });
    }

    return resolution;
  }

  // `null` means the earlier sighting reached no foreground decision, so this one is
  // decided as a new arrival.
  #repeat(
    owner: string,
    event: NativeObservation,
    control: boolean,
  ): ForegroundResolution | null {
    if (!control || !isControlled(event.presentation)) {
      return "delegate-original";
    }

    if (isExpired(event.expires, this.#options.now())) {
      return "suppress-original";
    }

    const stored = this.#occurrences.resolution(owner, "received", event);

    if (stored === "headless") {
      return null;
    }

    return stored ?? "suppress-original";
  }

  async #handleInteraction(owner: string, event: NativeInteraction) {
    const interaction = this.#validate(owner, event);

    if (interaction === null) {
      return;
    }

    const background = getBackgroundAction(interaction);

    if (background !== null) {
      // Observed before `run`, which awaits the handler: a listener must not wait on it.
      this.#observe(interaction, event);

      return this.#runner.run(
        { kind: "action", interaction: background },
        event,
        null,
        this.#idempotency(owner, event, "action", background.action),
      );
    }

    const foreground = getForegroundInteraction<TSchema>(interaction);

    const admitted =
      foreground === null
        ? null
        : this.#options.interactions.admit(
            foreground,
            this.#admission(owner, event, interaction),
          );

    // Observed after `admit`, so a listener that reads the queue finds this interaction in it.
    this.#observe(interaction, event);

    if (admitted?.status === "failed") {
      this.#events.emit("error", { error: admitted.error });
    }
  }

  #validate(owner: string, event: NativeInteraction) {
    const decoded = this.#decode(event);

    if (decoded.status !== "valid") {
      this.#emitUndecodable(decoded);

      return null;
    }

    const result = getInteraction(
      this.#options.schema,
      decoded.notification,
      event,
      {
        id: this.#createId("interaction"),
        timestamp: this.#options.now(),
      },
    );

    if (result.status === "invalid") {
      this.#events.emit("invalid", { error: result.error });

      return null;
    }

    const kind = `${event.kind}:${event.action ?? "body"}`;

    if (!this.#occurrences.accept(owner, kind, event, this.#options.now())) {
      return null;
    }

    return result.value;
  }

  #admission(
    owner: string,
    event: NativeInteraction,
    interaction: InteractionOf<TSchema>,
  ): InteractionAdmission {
    return {
      expires: {
        at: Math.min(
          interaction.captured.at + INTERACTION_AGE,
          interaction.expires?.at ?? Number.POSITIVE_INFINITY,
        ),
      },
      idempotency: this.#idempotency(owner, event, event.kind, event.action),
    };
  }

  #idempotency(
    owner: string,
    event: NativeObservation,
    kind: string,
    action: string | null,
  ) {
    if (event.occurrence?.confidence !== "native") {
      return null;
    }

    return {
      key: JSON.stringify([
        this.#options.namespace,
        owner,
        kind,
        action,
        event.occurrence.id,
      ]),
    };
  }

  #observe(interaction: InteractionOf<TSchema>, event: NativeObservation) {
    this.#events.emit("interaction", {
      interaction,
      native: getTypedObservation(this.#options.adapter, event).native,
    });
  }

  #present(
    event: NativeObservation,
    envelope: WireEnvelope,
    explicit: NotificationContent | undefined,
    options: OperationOptions = {},
  ): Promise<SubmissionResult> {
    const owner = this.#options.displayOwner;

    if (event.presentation !== "application-controlled" || owner === null) {
      return failPresentation("UNSUPPORTED_OPERATION");
    }

    const content = {
      ...event.content,
      ...Object.fromEntries(
        Object.entries({ ...explicit }).filter(
          ([, value]) => value !== undefined,
        ),
      ),
    };

    if (!hasText(content.title) && !hasText(content.body)) {
      return failPresentation("INVALID_PAYLOAD");
    }

    const now = this.#options.now();

    return this.#options.present(
      {
        type: envelope.type,
        ref: createNotificationRef(
          this.#options.namespace,
          owner,
          this.#createId("attention"),
        ),
        envelope: JSON.stringify(envelope),
        content,
        android: {},
        ios: {},
      },
      {
        ...options,
        timeout: Math.max(
          0,
          Math.min(
            MAX_BACKGROUND_TIMEOUT,
            (event.expires?.at ?? Number.POSITIVE_INFINITY) - now,
            (envelope.expires?.at ?? Number.POSITIVE_INFINITY) - now,
          ),
        ),
      },
    );
  }
}
