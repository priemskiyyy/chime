import type { ExecutionContext } from "src/types/ExecutionContext";

/** Whether the app is in front and nothing is known to cover it. */
export const isInUse = ({ phase, interaction }: ExecutionContext) =>
  phase === "foreground" && interaction !== "unavailable";
