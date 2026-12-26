import type { ScriptEntry } from "src/world/types/ScriptEntry";

export const formatScript = (script: ScriptEntry[]) =>
  script
    .map(
      ({ step, then }, index) =>
        `${String(index).padStart(2)}: ${JSON.stringify(step)}${then === "continue" ? "  (no settle)" : ""}`,
    )
    .join("\n");
