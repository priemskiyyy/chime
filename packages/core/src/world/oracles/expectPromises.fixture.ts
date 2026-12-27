import { checkTrace } from "src/world/oracles/checkTrace.fixture";
import { KNOWN_BUGS } from "src/world/oracles/knownBugs.fixture";
import { KNOWN_LIMITS } from "src/world/oracles/knownLimits.fixture";
import { runScript } from "src/world/runner/runScript.fixture";
import { formatScript } from "src/world/script/formatScript.fixture";
import type { Reaction } from "src/world/types/Reaction";
import type { ScriptEntry } from "src/world/types/ScriptEntry";
import { expect } from "vitest";

/** Plays one story, fails with the story when a promise is broken, and says how many callbacks it had. */
export const expectPromises = async (
  script: ScriptEntry[],
  inside: Reaction | null = null,
) => {
  const trace = await runScript(script, { timers: "fake", inside });

  const found = checkTrace(trace).filter(
    ({ kind }) => !(kind in KNOWN_LIMITS) && !(kind in KNOWN_BUGS),
  );

  if (found.length > 0) {
    expect.fail(
      [
        ...found.map(({ kind, message }) => `${kind}: ${message}`),
        formatScript(script),
        `inside: ${JSON.stringify(inside)}`,
      ].join("\n"),
    );
  }

  return trace.callbacks;
};
