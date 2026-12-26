import fc from "fast-check";
import { test } from "vitest";

import { checkTrace } from "src/world/oracles/checkTrace.fixture";
import { KNOWN_BUGS } from "src/world/oracles/knownBugs.fixture";
import { KNOWN_LIMITS } from "src/world/oracles/knownLimits.fixture";
import { runScript } from "src/world/runner/runScript.fixture";
import { formatScript } from "src/world/script/formatScript.fixture";
import { minimizeScript } from "src/world/script/minimizeScript.fixture";
import { scriptArbitrary } from "src/world/script/scriptArbitrary.fixture";
import type { ScriptEntry } from "src/world/types/ScriptEntry";
import type { TimerMode } from "src/world/types/TimerMode";

const SURVEY = process.env["WORLD_SURVEY"] === "1";
const COUNTS = process.env["WORLD_COUNTS"] === "1";
const RUNS = Number(process.env["WORLD_RUNS"] ?? 2000);
const ONLY = (process.env["WORLD_ONLY"] ?? "").split(",").filter(Boolean);
const SEED = Number(process.env["WORLD_SEED"] ?? 20260210);

const getClass = ({ kind }: { kind: string }) => {
  if (kind in KNOWN_LIMITS) {
    return `${kind} [documented]`;
  }

  if (kind in KNOWN_BUGS) {
    return `${kind} [known bug]`;
  }

  return kind;
};

const getClasses = async (script: ScriptEntry[], timers: TimerMode) =>
  checkTrace(await runScript(script, { timers })).map(getClass);

test.skipIf(!SURVEY)(
  "survey of every failure class",
  async () => {
    const out: string[] = [];

    for (const timers of ["fake", "real"] satisfies TimerMode[]) {
      const scripts = fc.sample(scriptArbitrary, { numRuns: RUNS, seed: SEED });
      const counts = new Map<string, number>();

      for (const script of scripts) {
        for (const name of new Set(await getClasses(script, timers))) {
          counts.set(name, (counts.get(name) ?? 0) + 1);
        }
      }

      out.push(`\n=== ${timers} timers: ${RUNS} scripts, seed ${SEED} ===`);

      if (counts.size === 0) {
        out.push("no violations");
      }

      for (const [name, count] of counts) {
        if (ONLY.length > 0 && !ONLY.includes(name)) {
          continue;
        }

        out.push(`\n--- ${name}: ${count} of ${RUNS} scripts`);

        if (COUNTS) {
          continue;
        }

        const result = await fc.check(
          fc.asyncProperty(scriptArbitrary, async (script) => {
            const found = await getClasses(script, timers);

            return !found.includes(name);
          }),
          { numRuns: RUNS, seed: SEED },
        );

        const shrunk = result.counterexample?.[0];

        if (shrunk === undefined) {
          out.push("(no counterexample found again)");

          continue;
        }

        const minimal = await minimizeScript(shrunk, async (candidate) =>
          (await getClasses(candidate, timers)).includes(name),
        );

        out.push(formatScript(minimal));

        const trace = await runScript(minimal, { timers });

        for (const violation of checkTrace(trace)) {
          if (getClass(violation) === name) {
            out.push(`=> ${violation.message}`);
          }
        }
      }
    }

    process.stdout.write(`${out.join("\n")}\n`);
  },
  1_800_000,
);
