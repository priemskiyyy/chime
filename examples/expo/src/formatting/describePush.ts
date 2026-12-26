import type { PushEndpoint, PushSnapshot } from "@priemskiyyy/chime";
import { match, P } from "ts-pattern";

import { formatCount } from "src/formatting/formatCount";
import type { Status } from "src/types/Status";

/** The push registration in words, from `usePushRegistration()`. */
export const describePush = (push: PushSnapshot<PushEndpoint>): Status =>
  match<PushSnapshot<PushEndpoint>, Status>(push)
    .with({ status: "error" }, ({ error }) => ({
      label: "Failed",
      tone: "danger",
      detail: error?.message ?? "Asking the provider for an address failed.",
    }))
    .with({ status: P.union("uninitialized", "unsupported") }, () => ({
      label: "Not registered",
      tone: "neutral",
      detail: "The app has not asked the provider for an address yet.",
    }))
    .with({ status: "ready", freshness: "stale" }, () => ({
      label: "Stale",
      tone: "warning",
      detail: "The token changed, and Chime is reading the new one.",
    }))
    .with({ status: "ready" }, ({ endpoints }) => ({
      label: "Registered",
      tone: "positive",
      detail: `${formatCount(endpoints.length, "endpoint")} a server can send to.`,
    }))
    .exhaustive();
