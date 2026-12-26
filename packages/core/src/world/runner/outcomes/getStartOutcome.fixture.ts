import type { StartupReport } from "src/types/StartupReport";
import type { Outcome } from "src/world/types/Outcome";

export const getStartOutcome = (report: StartupReport): Outcome => ({
  status: report.status,
  code: report.status === "failed" ? report.error.code : null,
  authorization: null,
  tokens: null,
  badge: null,
});
