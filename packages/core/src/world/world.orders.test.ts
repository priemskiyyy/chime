import { expectPromises } from "src/world/oracles/expectPromises.fixture";
import { BEGINNINGS } from "src/world/script/beginnings.fixture";
import { listOrders } from "src/world/script/listOrders.fixture";
import { overlap } from "src/world/script/overlap.fixture";
import { settle } from "src/world/script/settle.fixture";
import { SHORT_STEPS } from "src/world/script/shortSteps.fixture";
import { test } from "vitest";

/*
 * Every short order, and not only the ones that a generator likes: the fuzz plays long random stories,
 * and this plays all short ones, also with all steps in one tick.
 *
 * WORLD_DEPTH says how long the orders are. Each step more takes thirty times longer.
 */
const DEPTH = Number(process.env["WORLD_DEPTH"] ?? 2);

/** The orders of the night take minutes. */
const PATIENCE = { timeout: 3_600_000 };

test.each(BEGINNINGS)(
  "every order of steps keeps every promise when $name",
  PATIENCE,
  async ({ steps }) => {
    const before = steps.map(settle);

    for (const order of listOrders(SHORT_STEPS, DEPTH)) {
      await expectPromises([...before, ...order.map(settle)]);
      await expectPromises([...before, ...order.map(overlap)]);
    }
  },
);
