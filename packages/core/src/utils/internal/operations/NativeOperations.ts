import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { LaneOutcome } from "src/types/internal/LaneOutcome";
import type { LocalNotificationRequest } from "src/types/LocalNotificationRequest";
import type { NativeDefinitions } from "src/types/NativeDefinitions";
import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NativePorts } from "src/types/NativePorts";
import type { NativeResult } from "src/types/NativeResult";
import type { NotificationRef } from "src/types/NotificationRef";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { OperationOptions } from "src/types/OperationOptions";
import type { SubmissionResult } from "src/types/SubmissionResult";
import { ChimeError } from "src/utils/ChimeError";
import { createRuntimeId } from "src/utils/common/createRuntimeId";
import { hasText } from "src/utils/common/hasText";
import { waitFor } from "src/utils/common/waitFor";
import { PROTOCOL_LIMITS } from "src/utils/constants/limits";
import { createNotificationRef } from "src/utils/internal/operations/createNotificationRef";
import { getRemaining } from "src/utils/internal/operations/getRemaining";
import { getUnsupported } from "src/utils/internal/operations/getUnsupported";
import { Lane } from "src/utils/internal/operations/Lane";
import { readOperationOptions } from "src/utils/internal/options/readOperationOptions";
import { encodeEnvelope } from "src/utils/protocol/encodeEnvelope";

const getTriggerTime = (request: { trigger: { at: number } }) => {
  const at: unknown = request.trigger?.at;

  if (typeof at === "number") {
    return at;
  }

  return Number.NaN;
};

const isFuture = (at: number, now: number) => Number.isFinite(at) && at > now;

const createInvalidTrigger = () =>
  new ChimeError({ code: "INVALID_TRIGGER", operation: "schedule" });

type SubmitOptions = {
  guard?: () => ChimeError | null;
  startup?: () => Promise<ChimeError | null> | null;
  gate?: "display" | "schedule" | "presentation";
};

export class NativeOperations<TSchema extends NotificationSchema> {
  #options;
  #sequence = 0;
  #localEvents = 0;
  #runtime = createRuntimeId();
  #lanes = new Map<string, Lane>();

  constructor(options: {
    schema: TSchema;
    definitions: NativeDefinitions;
    namespace: string;
    descriptor: AdapterDescriptor;
    ports: () => NativePorts | undefined;
    guard: () => ChimeError | null;
    started: () => Promise<ChimeError | null> | null;
    presentationGuard: () => ChimeError | null;
    commits: () => number;
    readDenied: (
      guard: () => ChimeError | null,
      baseline: number,
    ) => Promise<boolean>;
    ready: () => Promise<void>;
    now: () => number;
    signal: AbortSignal;
    report: (code: DiagnosticCode) => void;
  }) {
    this.#options = options;
  }

  display = (
    request: LocalNotificationRequest<TSchema>,
    options: OperationOptions = {},
  ) => {
    const read = readOperationOptions(options, "display");

    if (read instanceof ChimeError) {
      return Promise.reject(read);
    }

    const operation = this.#operation();
    const prepared = this.#prepare(request, "display");

    if (prepared instanceof ChimeError) {
      return this.#fail(operation, prepared);
    }

    return this.#submit(
      prepared.ref,
      operation,
      read,
      () => this.#show("display", prepared),
      { gate: "display" },
    );
  };

  present = async (
    request: Omit<NativeNotificationRequest, "actions">,
    options: OperationOptions & { timeout: number },
  ): Promise<SubmissionResult> => {
    const operation = this.#operation();
    const deadline = this.#options.now() + options.timeout;

    const ready = await waitFor(
      this.#options.ready,
      options,
      "presentation.ready",
      "not-started",
      this.#options.signal,
    );

    if (ready.status === "failed") {
      return { status: "failed", operation, error: ready.error };
    }

    const shown = { ...request, actions: this.#actions(request.type) };

    return this.#submit(
      request.ref,
      operation,
      {
        ...options,
        timeout: getRemaining(options, deadline, this.#options.now()),
      },
      () => this.#show("presentation", shown),
      {
        guard: this.#options.presentationGuard,
        startup: () => null,
        gate: "presentation",
      },
    );
  };

  schedule = (
    request: LocalNotificationRequest<TSchema> & {
      trigger: { at: number };
    },
    options: OperationOptions = {},
  ) => {
    const read = readOperationOptions(options, "schedule");

    if (read instanceof ChimeError) {
      return Promise.reject(read);
    }

    const operation = this.#operation();
    const prepared = this.#prepare(request, "schedule");

    if (prepared instanceof ChimeError) {
      return this.#fail(operation, prepared);
    }

    const trigger = { at: getTriggerTime(request) };

    if (!isFuture(trigger.at, this.#options.now())) {
      return this.#fail(operation, createInvalidTrigger());
    }

    return this.#submit(
      prepared.ref,
      operation,
      read,
      () => {
        const schedule = this.#options.ports()?.schedule;

        if (schedule === undefined) {
          return getUnsupported("schedule");
        }

        if (!isFuture(trigger.at, this.#options.now())) {
          return { status: "rejected", error: createInvalidTrigger() };
        }

        return schedule(prepared, trigger);
      },
      { gate: "schedule" },
    );
  };

  remove = (
    domain: "displayed" | "scheduled",
    input: string | NotificationRef,
    options: OperationOptions = {},
  ) => {
    const read = readOperationOptions(options, domain);

    if (read instanceof ChimeError) {
      return Promise.reject(read);
    }

    const operation = this.#operation();
    const descriptor = this.#options.descriptor;

    const ref =
      typeof input === "string"
        ? createNotificationRef(this.#options.namespace, descriptor.id, input)
        : Object.freeze({
            ...input,
            native: Object.freeze({ ...input.native }),
          });

    if (
      ref.namespace !== this.#options.namespace ||
      ref.owner !== descriptor.id
    ) {
      return this.#fail(
        operation,
        new ChimeError({ code: "OWNERSHIP_MISMATCH", operation: domain }),
      );
    }

    return this.#submit(ref, operation, read, async () => {
      const ports = this.#options.ports();

      const remove =
        domain === "displayed"
          ? ports?.displayed?.dismiss
          : ports?.scheduled?.cancel;

      if (remove === undefined) {
        return getUnsupported(domain);
      }

      const result = await remove(ref);

      if (result.status !== "accepted") {
        return result;
      }

      return { status: "accepted", value: ref };
    });
  };

  dispose = () => {
    this.#lanes.clear();
  };

  #operation() {
    this.#sequence += 1;

    return { id: `operation-${this.#sequence}` };
  }

  #fail(
    operation: { id: string },
    error: ChimeError,
  ): Promise<SubmissionResult> {
    return Promise.resolve({ status: "failed", operation, error });
  }

  #actions(type: string) {
    return [...(this.#options.definitions.get(type)?.actions ?? [])];
  }

  #prepare(
    request: LocalNotificationRequest<TSchema>,
    operation: "display" | "schedule",
  ): NativeNotificationRequest | ChimeError {
    const failure = this.#options.guard();

    if (failure !== null) {
      return failure;
    }

    if (
      typeof request.id !== "string" ||
      request.id.length === 0 ||
      request.id.length > PROTOCOL_LIMITS.identifier
    ) {
      return new ChimeError({
        code: "INVALID_PAYLOAD",
        operation: `${operation}.id`,
      });
    }

    const content = { ...request.content };

    if (!hasText(content.title) && !hasText(content.body)) {
      return new ChimeError({
        code: "INVALID_PAYLOAD",
        operation: `${operation}.content`,
      });
    }

    this.#localEvents += 1;

    const encoded = encodeEnvelope(this.#options.schema, {
      type: request.type,
      data: request.data,
      event: request.event ?? {
        id: `local-${this.#runtime}-${this.#options.now()}-${this.#localEvents}`,
      },
      ...(request.expires === undefined ? {} : { expires: request.expires }),
      ...(request.audience === undefined ? {} : { audience: request.audience }),
    });

    if (encoded.status === "invalid") {
      return encoded.error;
    }

    return {
      type: request.type,
      ref: createNotificationRef(
        this.#options.namespace,
        this.#options.descriptor.id,
        request.id,
      ),
      envelope: encoded.value,
      content,
      actions: this.#actions(request.type),
      android: {
        ...(request.android?.channel === undefined
          ? {}
          : { channel: { ...request.android.channel } }),
        ...(request.android?.group === undefined
          ? {}
          : { group: { ...request.android.group } }),
      },
      ios: {
        ...(request.ios?.thread === undefined
          ? {}
          : { thread: { ...request.ios.thread } }),
      },
    };
  }

  #show(
    operation: "display" | "presentation",
    request: NativeNotificationRequest,
  ) {
    const display = this.#options.ports()?.display;

    if (display === undefined) {
      return getUnsupported(operation);
    }

    return display(request);
  }

  #lane(key: string) {
    const existing = this.#lanes.get(key);

    if (existing !== undefined) {
      return existing;
    }

    const lane = new Lane({
      now: this.#options.now,
      signal: this.#options.signal,
      onIdle: () => {
        this.#lanes.delete(key);
      },
    });

    this.#lanes.set(key, lane);

    return lane;
  }

  async #permit(
    operation: "display" | "schedule" | "presentation",
    guard: () => ChimeError | null,
    baseline: number,
  ) {
    if (!(await this.#options.readDenied(guard, baseline))) {
      return null;
    }

    return new ChimeError({ code: "PERMISSION_REQUIRED", operation });
  }

  async #submit(
    ref: NotificationRef,
    operation: { id: string },
    options: OperationOptions & { timeout: number },
    call: () =>
      NativeResult<NotificationRef> | Promise<NativeResult<NotificationRef>>,
    {
      guard = this.#options.guard,
      startup = this.#options.started,
      gate,
    }: SubmitOptions = {},
  ): Promise<SubmissionResult> {
    const key = JSON.stringify([ref.namespace, ref.owner, ref.id]);
    const baseline = this.#options.commits();

    const outcome = await this.#lane(key).run({
      operation: "native.submit",
      options,
      guard,
      startup,
      ...(gate === undefined
        ? {}
        : { gate: () => this.#permit(gate, guard, baseline) }),
      call,
      onLate: (late) => {
        this.#options.report(
          late.status === "accepted"
            ? "operation.reconciled.submitted"
            : "operation.reconciled.failed",
        );
      },
    });

    return this.#describe(outcome, ref, operation);
  }

  #describe(
    outcome: LaneOutcome<NotificationRef>,
    ref: NotificationRef,
    operation: { id: string },
  ): SubmissionResult {
    if (outcome.status === "accepted") {
      this.#options.report("operation.submitted");

      return { status: "submitted", operation, ref: outcome.value };
    }

    if (outcome.status === "unknown") {
      this.#options.report("operation.unknown");

      return { status: "unknown", operation, ref, error: outcome.error };
    }

    if (outcome.status === "blocked") {
      return {
        status: "failed",
        operation,
        error: new ChimeError({
          code: "OUTCOME_UNKNOWN",
          operation: "native.submit",
        }),
      };
    }

    return { status: "failed", operation, error: outcome.error };
  }
}
