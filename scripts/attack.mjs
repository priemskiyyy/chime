import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { workspace } from "./packages.mjs";

// What takes minutes and tries to break Chime. `pnpm check` asks whether it is right, and this looks for what nobody thought of.
const ATTACKS = [
  {
    name: "orders",
    says: "every short order of steps after each beginning, and every act inside of every callback",
    script: "test:orders",
    env: {},
  },
  {
    name: "world",
    says: "random stories of a phone that changes, with both kinds of timers",
    script: "test:world",
    // Other stories each time. A run that fails prints its seed.
    env: { WORLD_SEED: String(Date.now() % 2_147_483_647) },
  },
  {
    name: "races",
    says: "long stories of a tap, a sign-out and a token that meet",
    script: "test:tear",
    env: {
      RACE_RUNS: "2000",
      RACE_SEED: String(Date.now() % 2_147_483_647),
    },
  },
  {
    name: "mistakes",
    says: "mistakes in the code that a test has to notice",
    script: "test:mutation",
    env: {},
  },
  {
    name: "evals",
    says: "the ticket for an agent can be solved, and its app does not solve it already",
    script: "test:evals",
    env: {},
  },
];

const list = () =>
  ATTACKS.map(({ name, says }) => `  ${name.padEnd(10)}${says}`).join("\n");

// `pnpm attack orders` runs only that one.
const [, , ...wanted] = process.argv;

const unknown = wanted.filter(
  (word) => !ATTACKS.some(({ name }) => name === word),
);

if (unknown.length > 0) {
  console.error(
    `There is no attack called ${unknown.join(", ")}. There are:\n\n${list()}`,
  );
  process.exit(1);
}

const chosen = ATTACKS.filter(
  ({ name }) => wanted.length === 0 || wanted.includes(name),
);

const failed = [];

// One after the other: each of them already uses every core.
for (const { name, says, script, env } of chosen) {
  const start = performance.now();

  console.log(`\n--- ${name}: ${says}\n`);

  const { status } = spawnSync("pnpm", ["--silent", "run", script], {
    cwd: workspace,
    // Your own WORLD_RUNS or RACE_SEED wins.
    env: { ...env, ...process.env },
    stdio: "inherit",
  });

  const seconds = ((performance.now() - start) / 1000).toFixed(0);

  if (status === 0) {
    console.log(`\n--- ${name} held (${seconds}s)`);
  } else {
    console.log(`\n--- ${name} BROKE it (${seconds}s)`);
    failed.push(name);
  }
}

if (failed.length > 0) {
  console.error(
    `\n${failed.length} of ${chosen.length} attacks broke something: ${failed.join(", ")}. Again, alone: pnpm attack ${failed[0]}`,
  );
  process.exit(1);
}

console.log(
  `\nChime held against ${chosen.length} of ${chosen.length} attacks.`,
);
