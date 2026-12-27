/**
 * Stable operational codes to branch on. Provider error text is never a
 * classifier, and never reaches a code or a message.
 *
 * @example
 * ```ts
 * const code: ChimeErrorCode = "DISPOSED";
 * ```
 */
export type ChimeErrorCode =
  | "INVALID_CONFIGURATION"
  | "INVALID_PAYLOAD"
  | "INVALID_ACTION"
  | "INVALID_TRIGGER"
  | "ASYNC_VALIDATION_UNSUPPORTED"
  | "UNSUPPORTED_OPERATION"
  | "OWNERSHIP_CONFLICT"
  | "OWNERSHIP_MISMATCH"
  | "DISPOSED"
  | "RUNTIME_NOT_STARTED"
  | "PERMISSION_REQUEST_CONFLICT"
  | "PERMISSION_REQUIRED"
  | "QUEUE_OVERFLOW"
  | "EXPIRED"
  | "NATIVE_REJECTION"
  | "TIMEOUT"
  | "CANCELLED"
  | "OUTCOME_UNKNOWN"
  | "INTERACTION_CONSUMER_CONFLICT"
  | "BACKGROUND_HANDLER_CONFLICT"
  | "BACKGROUND_HANDLER_MISSING"
  | "NOT_CURRENT";
