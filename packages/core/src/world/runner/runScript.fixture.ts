import { playScript } from "src/world/runner/playScript.fixture";
import { waitForMacrotask } from "src/world/runner/waitForMacrotask.fixture";
import { watchTimers } from "src/world/runner/watchTimers.fixture";
import type { Reaction } from "src/world/types/Reaction";
import type { ScriptEntry } from "src/world/types/ScriptEntry";
import type { TimerMode } from "src/world/types/TimerMode";
import type { Trace } from "src/world/types/Trace";

export const runScript = async (
  script: ScriptEntry[],
  options: { timers: TimerMode; inside?: Reaction | null },
): Promise<Trace> => {
  const unhandled: string[] = [];

  const onUnhandled = (reason: unknown) => {
    unhandled.push(String(reason));
  };

  process.on("unhandledRejection", onUnhandled);

  const timers = watchTimers(options.timers);

  try {
    return await playScript(
      script,
      options.timers,
      timers,
      unhandled,
      options.inside ?? null,
    );
  } finally {
    await waitForMacrotask();
    timers.stop();
    process.off("unhandledRejection", onUnhandled);
  }
};
