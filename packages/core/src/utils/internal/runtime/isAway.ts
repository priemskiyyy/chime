import type { ExecutionContext } from "src/types/ExecutionContext";

/** Whether it is known that nobody has the application in front. */
export const isAway = (execution: ExecutionContext) =>
  execution.runtime === "headless" || execution.visibility === "background";
