import type { BadgeResult } from "src/types/BadgeResult";
import type { Outcome } from "src/world/types/Outcome";

export const getBadgeOutcome = (result: BadgeResult): Outcome => ({
  status: result.status,
  code: result.status === "ready" ? null : result.error.code,
  authorization: null,
  tokens: null,
  badge: result.status === "ready" ? result.value : null,
});
