import type { BadgeResult, SubmissionResult } from "@priemskiyyy/chime";
import { match } from "ts-pattern";

import type { Status } from "src/types/Status";

type DescribableResult =
  | SubmissionResult
  | BadgeResult
  | { status: "pending" }
  | { status: "discarded" };

/**
 * The answer of a call in words: a submission, a badge read or write, a retry
 * or a discard. A submission says the native API accepted the request; it
 * never says the notification is on the screen, so a submitted receipt says so
 * too.
 */
export const describeResult = (result: DescribableResult): Status =>
  match<DescribableResult, Status>(result)
    .with({ status: "submitted" }, ({ ref }) => ({
      tone: "positive",
      label: "Submitted",
      detail: `The native API accepted "${ref.id}". That is not proof it is visible.`,
    }))
    .with({ status: "ready" }, ({ value }) => ({
      tone: "positive",
      label: `Badge is ${value}`,
      detail: "The OS answered with this count. A launcher can still hide it.",
    }))
    .with({ status: "pending" }, () => ({
      tone: "info",
      label: "Queued again",
      detail: "Relay's consumer will take it when the app is in front.",
    }))
    .with({ status: "discarded" }, () => ({
      tone: "neutral",
      label: "Discarded",
      detail: "Chime dropped it. Relay will never run it.",
    }))
    .with({ status: "failed" }, ({ error }) => ({
      tone: "danger",
      label: `Failed: ${error.code}`,
      detail: error.message,
    }))
    .with({ status: "unknown" }, ({ error }) => ({
      tone: "warning",
      label: "Outcome unknown",
      detail: `${error.message} It may have taken effect: read before trying again.`,
    }))
    .exhaustive();
