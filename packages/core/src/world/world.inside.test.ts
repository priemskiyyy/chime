import { expectPromises } from "src/world/oracles/expectPromises.fixture";
import { BEGINNINGS } from "src/world/script/beginnings.fixture";
import { listOrders } from "src/world/script/listOrders.fixture";
import { settle } from "src/world/script/settle.fixture";
import { SHORT_STEPS } from "src/world/script/shortSteps.fixture";
import { test } from "vitest";

/*
 * What an application does while Chime tells it something: every act inside of every callback of every
 * short order. WORLD_INSIDE says how long the orders are, and each step more takes thirty times longer.
 */
const DEPTH = Number(process.env["WORLD_INSIDE"] ?? 0);

/** The orders of the night take minutes. */
const PATIENCE = { timeout: 3_600_000 };

/** No time passes while a callback runs, and the operating system does not show or hide the app in one. */
const INSIDE_STEPS = SHORT_STEPS.filter(
  ({ kind }) => kind !== "clock" && kind !== "execution" && kind !== "launch",
);

test.each(BEGINNINGS)(
  "whatever is done inside of any callback keeps every promise when $name",
  PATIENCE,
  async ({ steps }) => {
    const before = steps.map(settle);

    for (const order of listOrders(SHORT_STEPS, DEPTH)) {
      const script = [...before, ...order.map(settle)];
      const callbacks = await expectPromises(script);

      for (let at = 0; at < callbacks; at += 1) {
        for (const act of INSIDE_STEPS) {
          await expectPromises(script, { at, act });
        }
      }
    }
  },
);
