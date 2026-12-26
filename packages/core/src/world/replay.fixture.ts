import { checkTrace } from "src/world/oracles/checkTrace.fixture";
import { KNOWN_BUGS } from "src/world/oracles/knownBugs.fixture";
import { KNOWN_LIMITS } from "src/world/oracles/knownLimits.fixture";
import { runScript } from "src/world/runner/runScript.fixture";
import type { ScriptEntry } from "src/world/types/ScriptEntry";
import type { TimerMode } from "src/world/types/TimerMode";

export const replay = async (
  script: ScriptEntry[],
  timers: TimerMode = "real",
) => {
  const trace = await runScript(script, { timers });

  const found = checkTrace(trace).filter(
    ({ kind }) => !(kind in KNOWN_LIMITS) && !(kind in KNOWN_BUGS),
  );

  return { trace, found };
};
