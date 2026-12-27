/**
 * What a diagnostic event reports. `observer.failed` is a listener or event
 * handler that threw; `adapter.*` and `execution.cleanup-failed` are
 * teardown or setup that failed; `initial.failed` is the launch notification
 * that could not be read; `presentation.*` is a notification the runtime
 * could not show or a `foreground` policy that threw; `interaction.*` is the
 * outcome of a consumer attempt, or an interaction that left the queue on its
 * own: `interaction.expired` was too old, and `interaction.dropped` belonged
 * to the `scope` that the application has left;
 * `operation.*` is a native submission, and
 * `operation.reconciled.submitted` or `operation.reconciled.failed` is how an
 * unknown one finally settled: the SDK accepted it late, or refused it.
 *
 * @example
 * ```ts
 * const code: DiagnosticCode = "interaction.uncertain";
 * ```
 */
export type DiagnosticCode =
  | "observer.failed"
  | "adapter.cleanup-failed"
  | "adapter.ready-failed"
  | "execution.cleanup-failed"
  | "initial.failed"
  | "presentation.failed"
  | "presentation.policy-failed"
  | "interaction.completed"
  | "interaction.dropped"
  | "interaction.expired"
  | "interaction.failed"
  | "interaction.uncertain"
  | "operation.submitted"
  | "operation.unknown"
  | "operation.reconciled.submitted"
  | "operation.reconciled.failed";
