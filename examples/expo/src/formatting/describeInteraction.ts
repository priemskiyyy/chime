import type { InteractionSummary } from "@priemskiyyy/chime";
import { match } from "ts-pattern";

import { NOTIFICATION_NAMES } from "src/formatting/constants/notificationNames";
import type { Status } from "src/types/Status";

const describeCause = (reason: InteractionSummary["reason"]) =>
  match(reason)
    .with("HANDLER_FAILED", () => "The handler threw (HANDLER_FAILED).")
    .with(
      "OUTCOME_UNKNOWN",
      () => "An attempt was abandoned and may have taken effect.",
    )
    .with(null, () => "Chime recorded no cause.")
    .exhaustive();

/** What a queued interaction is, and what its state means for the person looking at the Inbox. */
export const describeInteraction = (
  interaction: InteractionSummary,
): { title: string; status: Status } => ({
  title: `${NOTIFICATION_NAMES[interaction.type] ?? interaction.type} ${interaction.kind}`,
  status: match<InteractionSummary, Status>(interaction)
    .with({ state: "pending" }, () => ({
      label: "Waiting",
      tone: "warning",
      detail:
        "Chime holds it until the app is in front and Relay's consumer is ready.",
    }))
    .with({ state: "handling" }, ({ attempts }) => ({
      label: "Handling",
      tone: "info",
      detail: `Relay's consumer is on attempt ${attempts}.`,
    }))
    .with({ state: "failed" }, ({ reason }) => ({
      label: "Failed",
      tone: "danger",
      detail: `${describeCause(reason)} Retry once the cause is fixed, or discard it.`,
    }))
    .with({ state: "uncertain" }, ({ reason }) => ({
      label: "Outcome unknown",
      tone: "warning",
      detail: `${describeCause(reason)} Retry only if running it twice is safe.`,
    }))
    .exhaustive(),
});
