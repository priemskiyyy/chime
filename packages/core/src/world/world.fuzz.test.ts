import fc from "fast-check";
import { afterAll, expect, test } from "vitest";

import { checkTrace } from "src/world/oracles/checkTrace.fixture";
import { KNOWN_BUGS } from "src/world/oracles/knownBugs.fixture";
import { KNOWN_LIMITS } from "src/world/oracles/knownLimits.fixture";
import { runScript } from "src/world/runner/runScript.fixture";
import { formatScript } from "src/world/script/formatScript.fixture";
import { minimizeScript } from "src/world/script/minimizeScript.fixture";
import { scriptArbitrary } from "src/world/script/scriptArbitrary.fixture";
import { describeTrace } from "src/world/trace/describeTrace.fixture";
import type { ScriptEntry } from "src/world/types/ScriptEntry";
import type { TimerMode } from "src/world/types/TimerMode";

const RUNS = Number(process.env["WORLD_RUNS"] ?? 2000);
const SEED = Number(process.env["WORLD_SEED"] ?? 20260210);
const STRICT = process.env["WORLD_STRICT"] === "1";
const IGNORE = (process.env["WORLD_IGNORE"] ?? "").split(",");

const getModes = (): TimerMode[] => {
  if (process.env["WORLD_TIMERS"] === "fake") {
    return ["fake"];
  }

  if (process.env["WORLD_TIMERS"] === "real") {
    return ["real"];
  }

  return ["fake", "real"];
};

const stats = new Map<string, number>();

const count = (key: string) => {
  stats.set(key, (stats.get(key) ?? 0) + 1);
};

afterAll(() => {
  if (process.env["WORLD_STATS"] !== "1") {
    return;
  }

  const lines = [...stats.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}: ${value}`);

  process.stdout.write(`world coverage\n${lines.join("\n")}\n`);
});

const isIgnored = (kind: string) =>
  IGNORE.includes(kind) ||
  (!STRICT && (kind in KNOWN_LIMITS || kind in KNOWN_BUGS));

const getFound = async (script: ScriptEntry[], timers: TimerMode) => {
  const trace = await runScript(script, { timers });

  for (const key of describeTrace(trace)) {
    count(key);
  }

  return checkTrace(trace).filter(({ kind }) => {
    if (isIgnored(kind)) {
      count(`ignored ${kind}`);

      return false;
    }

    return true;
  });
};

for (const timers of getModes()) {
  test(`the world is the oracle with ${timers} timers (seed ${SEED}, ${RUNS} runs)`, async () => {
    const result = await fc.check(
      fc.asyncProperty(scriptArbitrary, async (script) => {
        const found = await getFound(script, timers);

        return found.length === 0;
      }),
      { numRuns: RUNS, seed: SEED },
    );

    const shrunk = result.counterexample?.[0];

    if (!result.failed || shrunk === undefined) {
      expect(result.failed).toBe(false);

      return;
    }

    const minimal = await minimizeScript(
      shrunk,
      async (candidate) => (await getFound(candidate, timers)).length > 0,
    );

    const found = await getFound(minimal, timers);

    expect.fail(
      [
        `the world disagreed with Chime (seed ${SEED}, ${timers} timers, script ${result.numRuns} of ${RUNS})`,
        "",
        "minimal replay:",
        formatScript(minimal),
        "",
        ...found.map(({ kind, message }) => `${kind}: ${message}`),
        "",
        `replay as data: ${JSON.stringify(minimal)}`,
      ].join("\n"),
    );
  }, 600_000);
}
