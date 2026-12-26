import type { ChimeOptions } from "src/types/ChimeOptions";
import type { NotificationAdapter } from "src/types/NotificationAdapter";
import type { NotificationSchema } from "src/types/NotificationSchema";
import { ChimeError } from "src/utils/ChimeError";
import {
  DEFAULT_DIAGNOSTICS_HISTORY,
  DEFAULT_INTERACTION_TIMEOUT,
  DEFAULT_NAMESPACE,
} from "src/utils/constants/defaults";
import {
  MAX_DIAGNOSTICS_HISTORY,
  MAX_NAMESPACE_LENGTH,
  MAX_TIMER_DELAY,
} from "src/utils/constants/limits";
import { readInteger } from "src/utils/internal/options/readInteger";

export const readOptions = (
  options: Pick<
    ChimeOptions<NotificationSchema, NotificationAdapter>,
    "namespace" | "now" | "interactions" | "diagnostics"
  >,
) => {
  const namespace = options.namespace ?? DEFAULT_NAMESPACE;

  if (
    typeof namespace !== "string" ||
    namespace.length === 0 ||
    namespace.length > MAX_NAMESPACE_LENGTH
  ) {
    throw new ChimeError({
      code: "INVALID_CONFIGURATION",
      operation: "configuration.namespace",
      message: `namespace must be a string of 1 to ${MAX_NAMESPACE_LENGTH} characters.`,
    });
  }

  return {
    namespace,
    now: options.now ?? (() => Date.now()),
    timeout: readInteger(
      options.interactions?.timeout ?? DEFAULT_INTERACTION_TIMEOUT,
      { name: "interactions.timeout", min: 1, max: MAX_TIMER_DELAY },
    ),
    history: readInteger(
      options.diagnostics?.history ?? DEFAULT_DIAGNOSTICS_HISTORY,
      { name: "diagnostics.history", min: 0, max: MAX_DIAGNOSTICS_HISTORY },
    ),
  };
};
