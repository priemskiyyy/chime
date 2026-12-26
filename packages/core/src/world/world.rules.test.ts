import { expect, test } from "vitest";

import { replay } from "src/world/replay.fixture";
import { settle } from "src/world/script/settle.fixture";
import { getCommandOutcome } from "src/world/trace/commands/getCommandOutcome.fixture";
import { getObservationTick } from "src/world/trace/getObservationTick.fixture";

const away = (visibility: "active" | "inactive" | "background") =>
  settle({ kind: "execution", runtime: "application", visibility });

test("coming back to the foreground reads the permission again, so a change made in Settings meanwhile is seen", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    away("inactive"),
    settle({ kind: "permission", value: "denied" }),
    away("active"),
  ]);

  const [last] = trace.observations.filter(({ step }) => step === 3);

  expect(found).toEqual([]);
  expect(last?.permission.authorization).toBe("denied");
});

test("a handler running when the app turns inactive and back completes and its record is removed", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    settle({ kind: "consume", ready: true, scope: null }),
    settle({ kind: "mode", target: "handler", mode: "hold" }),
    settle({ kind: "press" }),
    away("inactive"),
    away("active"),
    settle({ kind: "release", target: "handler", order: "all" }),
  ]);

  const [call] = trace.handlerCalls;
  const [after] = trace.observations.filter(({ step }) => step === 6);

  expect(found).toEqual([]);
  expect(call?.ended?.aborted).toBe(false);
  expect(after?.interactions).toEqual([]);
});

test("a handler running when the app goes to the background is abandoned and parked as uncertain", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    settle({ kind: "consume", ready: true, scope: null }),
    settle({ kind: "mode", target: "handler", mode: "hold" }),
    settle({ kind: "press" }),
    away("background"),
    away("active"),
    settle({ kind: "release", target: "handler", order: "all" }),
  ]);

  const [after] = trace.observations.filter(({ step }) => step === 6);

  expect(found).toEqual([]);
  expect(trace.handlerCalls[0]?.ended?.aborted).toBe(true);
  expect(after?.interactions.map(({ state }) => state)).toEqual(["uncertain"]);
});

test("a permission read the world holds for 3 seconds does not stop a display: it is submitted after the bound, not before", async () => {
  const { trace, found } = await replay(
    [
      settle({ kind: "start" }),
      settle({ kind: "permission", value: "denied" }),
      settle({ kind: "mode", target: "permission-read", mode: "hold" }),
      settle({ kind: "display" }),
      settle({ kind: "clock", advance: 2_999 }),
      settle({ kind: "clock", advance: 1 }),
    ],
    "fake",
  );

  const display = trace.commands.find(({ op }) => op === "display");

  const early = trace.calls.filter(
    ({ op, invoked }) =>
      op === "display" && invoked < getObservationTick(trace, 4),
  );

  expect(found).toEqual([]);
  expect(early).toEqual([]);
  expect(display?.resolved?.tick).toBeGreaterThan(getObservationTick(trace, 4));
  expect(getCommandOutcome(trace, 3, "display")?.status).toBe("submitted");
});

test("a gate read that finds the world as it was publishes nothing", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    settle({ kind: "permissions.refresh" }),
    settle({ kind: "display" }),
    settle({ kind: "display" }),
    settle({ kind: "schedule", delay: 500 }),
  ]);

  const first = trace.commands.find(({ op }) => op === "display");

  const gated = trace.notes.filter(
    ({ tick }) =>
      tick > (first?.issued ?? Infinity) && tick < getObservationTick(trace, 4),
  );

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 4, "schedule")?.status).toBe("submitted");
  expect(gated).toEqual([]);
});
