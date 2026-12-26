import type { PermissionSnapshot, PermissionState } from "@priemskiyyy/chime";
import { match, P } from "ts-pattern";

import type { Status } from "src/types/Status";

const AUTHORIZATION = {
  "not-determined": {
    label: "Not asked",
    tone: "neutral",
    detail:
      "The OS has never asked. It shows its prompt once, when the app requests.",
  },
  denied: {
    label: "Denied",
    tone: "danger",
    detail:
      "The OS will not ask again. Only the person can change this, in the system settings.",
  },
  authorized: {
    label: "Allowed",
    tone: "positive",
    detail: "The OS lets the app show alerts, play sounds and set the badge.",
  },
  provisional: {
    label: "Quiet",
    tone: "info",
    detail:
      "Provisional: notifications arrive quietly in the notification center.",
  },
  ephemeral: {
    label: "Temporary",
    tone: "info",
    detail: "Ephemeral: the OS allows notifications for a short session.",
  },
  unknown: {
    label: "Unknown",
    tone: "warning",
    detail:
      "Chime has not read the OS settings, or the OS reported a state it does not know.",
  },
} satisfies Record<PermissionState["authorization"], Status>;

const DENIED_BUT_ASKABLE = {
  label: "Denied",
  tone: "warning",
  detail:
    "Notifications are off, and the system can still ask. Press Ask for permission. Android stops asking after two denials.",
} satisfies Status;

/** The last known OS permission in words, from `useNotificationPermission()`. */
export const describePermission = (permission: PermissionSnapshot): Status =>
  match<PermissionSnapshot, Status>(permission)
    .with({ status: "error" }, ({ error }) => ({
      label: "Read failed",
      tone: "danger",
      detail: error?.message ?? "Reading the OS settings failed.",
    }))
    .with(
      { authorization: "denied", canAsk: P.not("no") },
      () => DENIED_BUT_ASKABLE,
    )
    .otherwise(({ authorization }) => AUTHORIZATION[authorization]);
