import type { ChimeErrorCode } from "src/types/ChimeErrorCode";

/**
 * The message a `ChimeError` carries when its creator gave none. Each one
 * says what went wrong in Chime's own words; provider error text never
 * reaches a message.
 *
 * @example
 * ```ts
 * const message = ERROR_MESSAGES.DISPOSED;
 * ```
 */
export const ERROR_MESSAGES = Object.freeze({
  INVALID_CONFIGURATION: "The configuration cannot work.",
  INVALID_PAYLOAD: "The data does not match its schema or the wire limits.",
  INVALID_ACTION:
    "The action is not declared for this notification, or its input is missing or unexpected.",
  INVALID_TRIGGER: "The trigger is not a future time.",
  ASYNC_VALIDATION_UNSUPPORTED:
    "The schema validates asynchronously, and Chime needs a synchronous validator.",
  UNSUPPORTED_OPERATION: "The adapter does not implement this operation.",
  OWNERSHIP_CONFLICT:
    "Another runtime already owns a native resource this adapter needs.",
  OWNERSHIP_MISMATCH:
    "This notification reference belongs to another namespace or adapter.",
  DISPOSED: "The Chime was disposed.",
  RUNTIME_NOT_STARTED: "The Chime has not started. Call start() first.",
  PERMISSION_REQUEST_CONFLICT:
    "A permission request with different options is already in flight.",
  PERMISSION_REQUIRED:
    "Notifications are turned off for this app. Ask with permissions.request() while canAsk is yes, or send the person to the system settings.",
  QUEUE_OVERFLOW: "The interaction queue is full.",
  EXPIRED: "The interaction expired before it was handled.",
  NATIVE_REJECTION: "The native SDK rejected or failed the operation.",
  TIMEOUT: "The operation ran past its deadline.",
  CANCELLED: "The operation was cancelled.",
  OUTCOME_UNKNOWN:
    "An earlier attempt may have taken effect, and its outcome is unknown.",
  INTERACTION_CONSUMER_CONFLICT:
    "An interaction consumer is already registered.",
  BACKGROUND_HANDLER_CONFLICT:
    "A different background handler is already registered.",
  BACKGROUND_HANDLER_MISSING:
    "A background action found no handler. Call registerBackgroundHandler() at the entry point.",
  NOT_CURRENT: "The record is no longer current.",
} satisfies Record<ChimeErrorCode, string>);
