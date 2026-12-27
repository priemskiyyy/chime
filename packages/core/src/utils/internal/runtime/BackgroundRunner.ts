import type { BackgroundContext } from "src/types/BackgroundContext";
import type { BackgroundEvent } from "src/types/BackgroundEvent";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationSchema } from "src/types/NotificationSchema";
import type { OperationOptions } from "src/types/OperationOptions";
import type { SubmissionResult } from "src/types/SubmissionResult";
import type { WireEnvelope } from "src/types/WireEnvelope";
import { ChimeError } from "src/utils/ChimeError";
import { isExpired } from "src/utils/common/isExpired";
import { waitFor } from "src/utils/common/waitFor";
import { MAX_BACKGROUND_TIMEOUT } from "src/utils/constants/limits";
import { failPresentation } from "src/utils/internal/runtime/failPresentation";

type Handler<TSchema extends NotificationSchema> = (
  event: BackgroundEvent<TSchema>,
  context: BackgroundContext,
) => void | Promise<void>;

const getEarliest = (...times: ({ at: number } | null)[]) => {
  const known = times.flatMap((time) => {
    if (time === null) {
      return [];
    }

    return [time.at];
  });

  if (known.length === 0) {
    return null;
  }

  return { at: Math.min(...known) };
};

export class BackgroundRunner<TSchema extends NotificationSchema> {
  #options;
  #handler: Handler<TSchema> | null = null;
  #attempts = new Set<AbortController>();

  constructor(options: {
    now: () => number;
    present: (
      observation: NativeObservation,
      envelope: WireEnvelope,
      content: NotificationContent | undefined,
      options: OperationOptions,
    ) => Promise<SubmissionResult>;
    fail: (error: ChimeError) => void;
  }) {
    this.#options = options;
  }

  register = (handler: Handler<TSchema>) => {
    this.#handler = handler;
  };

  unregister = () => {
    this.#handler = null;
  };

  close = () => {
    this.#handler = null;

    for (const controller of this.#attempts) {
      controller.abort();
    }

    this.#attempts.clear();
  };

  run = async (
    event: BackgroundEvent<TSchema>,
    observation: NativeObservation,
    envelope: WireEnvelope | null,
    idempotency: BackgroundContext["idempotency"],
  ) => {
    const issued =
      event.kind === "action"
        ? event.interaction.expires
        : event.notification.expires;

    const expires = getEarliest(observation.expires, issued);

    if (isExpired(expires, this.#options.now())) {
      this.#options.fail(
        new ChimeError({
          code: "EXPIRED",
          operation: event.kind === "action" ? "interactions" : "background",
        }),
      );

      return;
    }

    const handler = this.#handler;

    if (handler === null) {
      this.#options.fail(
        new ChimeError({
          code: "BACKGROUND_HANDLER_MISSING",
          operation: "background",
        }),
      );

      return;
    }

    const controller = new AbortController();

    this.#attempts.add(controller);

    const context = this.#createContext(
      controller,
      observation,
      envelope,
      expires,
      idempotency,
    );

    const result = await waitFor(
      () => handler(event, context),
      { timeout: this.#getTimeout(expires) },
      "background",
      "unknown",
      controller.signal,
    );

    this.#attempts.delete(controller);
    controller.abort();

    if (result.status === "failed") {
      this.#options.fail(result.error);
    }
  };

  #createContext(
    controller: AbortController,
    observation: NativeObservation,
    envelope: WireEnvelope | null,
    expires: BackgroundContext["expires"],
    idempotency: BackgroundContext["idempotency"],
  ): BackgroundContext {
    let presentation: Promise<SubmissionResult> | null = null;

    return {
      signal: controller.signal,
      idempotency,
      expires,
      present: (content) => {
        if (envelope === null || controller.signal.aborted) {
          return failPresentation("UNSUPPORTED_OPERATION");
        }

        if (presentation === null) {
          presentation = this.#options.present(observation, envelope, content, {
            signal: controller.signal,
          });
        }

        return presentation;
      },
    };
  }

  #getTimeout(expires: BackgroundContext["expires"]) {
    const now = this.#options.now();

    return Math.min(
      MAX_BACKGROUND_TIMEOUT,
      Math.max(1, (expires?.at ?? now + MAX_BACKGROUND_TIMEOUT) - now),
    );
  }
}
