import type { ChimeOptions } from "src/types/ChimeOptions";
import type { DiagnosticCode } from "src/types/DiagnosticCode";
import type { ExecutionContext } from "src/types/ExecutionContext";
import type { ForegroundDecision } from "src/types/ForegroundDecision";
import type { ForegroundResolution } from "src/types/ForegroundResolution";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationSchema } from "src/types/NotificationSchema";
import { assertUnreachable } from "src/utils/common/assertUnreachable";
import { isExpired } from "src/utils/common/isExpired";
import { noop } from "src/utils/common/noop";
import { isControlled } from "src/utils/internal/runtime/isControlled";
import { isOwnLocal } from "src/utils/internal/runtime/isOwnLocal";

type Decision = {
  resolution: ForegroundResolution;
  content: NotificationContent | undefined;
};

const resolve = (resolution: ForegroundResolution): Decision => ({
  resolution,
  content: undefined,
});

export const decideForeground = <TSchema extends NotificationSchema>(
  subject: {
    notification: NotificationOf<TSchema>;
    event: NativeObservation;
    control: boolean;
  },
  context: {
    foreground: ChimeOptions<TSchema, NotificationAdapter>["foreground"];
    execution: ExecutionContext;
    now: () => number;
    report: (code: DiagnosticCode) => void;
  },
): Decision => {
  const { notification, event, control } = subject;

  if (!control) {
    return resolve("delegate-original");
  }

  if (isOwnLocal(event)) {
    return resolve("permit-original");
  }

  if (!isControlled(event.presentation)) {
    return resolve("delegate-original");
  }

  const now = context.now();

  if (isExpired(event.expires, now) || isExpired(notification.expires, now)) {
    return resolve("suppress-original");
  }

  try {
    const decision: ForegroundDecision = context.foreground?.(notification, {
      execution: context.execution,
      presentation: event.presentation,
    }) ?? { action: "delegate" };

    if ("then" in decision && typeof decision.then === "function") {
      Promise.resolve(decision).catch(noop);

      return resolve("suppress-original");
    }

    if (decision.action === "present") {
      return { resolution: "permit-original", content: decision.content };
    }

    if (decision.action === "delegate") {
      return resolve("delegate-original");
    }

    if (decision.action === "suppress") {
      return resolve("suppress-original");
    }

    return assertUnreachable(decision);
  } catch {
    context.report("presentation.policy-failed");

    return resolve("suppress-original");
  }
};
