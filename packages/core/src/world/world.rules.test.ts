import { Chime } from "src/utils/Chime";
import { createWorld } from "src/world/fake/createWorld.fixture";
import { replay } from "src/world/replay.fixture";
import { settleMicrotasks } from "src/world/runner/settleMicrotasks.fixture";
import { schema } from "src/world/schema.fixture";
import { settle } from "src/world/script/settle.fixture";
import { getCommandOutcome } from "src/world/trace/commands/getCommandOutcome.fixture";
import { getObservationTick } from "src/world/trace/getObservationTick.fixture";
import type { Trace } from "src/world/types/Trace";
import { expect, test } from "vitest";

const inUse = settle({
  kind: "execution",
  phase: "foreground",
  interaction: "available",
});

const covered = settle({
  kind: "execution",
  phase: "foreground",
  interaction: "unavailable",
});

const behind = settle({
  kind: "execution",
  phase: "background",
  interaction: "unavailable",
});

test("coming back to the app reads the permission again, so a change made in Settings meanwhile is seen", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    covered,
    settle({ kind: "permission", value: "denied" }),
    inUse,
  ]);

  const [last] = trace.observations.filter(({ step }) => step === 3);

  expect(found).toEqual([]);
  expect(last?.permission.authorization).toBe("denied");
});

test("a handler running when something covers the app and leaves again completes and its record is removed", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    settle({ kind: "consume", ready: true, scope: null }),
    settle({ kind: "mode", target: "handler", mode: "hold" }),
    settle({ kind: "press" }),
    covered,
    inUse,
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
    behind,
    inUse,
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

const ann = settle({ kind: "consume", ready: true, scope: "ann" });
const bob = settle({ kind: "consume", ready: true, scope: "bob" });

const getHandled = ({ handlerCalls }: Trace) =>
  handlerCalls.map(({ delivery }) => delivery);

test("the press that opens the app waits in the SDK until the Chime starts, and is handled once", async () => {
  const { trace, found } = await replay([
    settle({ kind: "launch" }),
    ann,
    settle({ kind: "start" }),
  ]);

  expect(found).toEqual([]);
  expect(getHandled(trace)).toEqual([0]);
});

test("the press that opens an app which a push had started is asked for again and handled", async () => {
  const { trace, found } = await replay([
    behind,
    settle({ kind: "start" }),
    ann,
    settle({ kind: "launch" }),
  ]);

  expect(found).toEqual([]);
  expect(getHandled(trace)).toEqual([3]);
});

test("a press that waits for nobody goes to the next person, and one that waits for somebody who leaves does not", async () => {
  const kept = await replay([
    settle({ kind: "start" }),
    ann,
    settle({ kind: "consumer", ready: false, scope: null }),
    settle({ kind: "press" }),
    settle({ kind: "consumer", ready: true, scope: "bob" }),
  ]);

  const dropped = await replay([
    settle({ kind: "start" }),
    ann,
    settle({ kind: "consumer", ready: false, scope: "ann" }),
    settle({ kind: "press" }),
    settle({ kind: "sign-out" }),
    bob,
  ]);

  expect(kept.found).toEqual([]);
  expect(getHandled(kept.trace)).toEqual([3]);
  expect(dropped.found).toEqual([]);
  expect(getHandled(dropped.trace)).toEqual([]);
});

test("a press that is being handled at the sign-out is stopped, and never runs for the next person", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    ann,
    settle({ kind: "mode", target: "handler", mode: "hold" }),
    settle({ kind: "press" }),
    settle({ kind: "sign-out" }),
    bob,
  ]);

  expect(found).toEqual([]);
  expect(getHandled(trace)).toEqual([3]);
  expect(trace.handlerCalls[0]?.ended?.aborted).toBe(true);
});

test("a second Chime over the same SDK is refused, and the first one goes on", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    ann,
    settle({ kind: "second" }),
    settle({ kind: "press" }),
  ]);

  expect(found).toEqual([]);
  expect(trace.seconds.map(({ code }) => code)).toEqual(["OWNERSHIP_CONFLICT"]);
  expect(getHandled(trace)).toEqual([3]);
});

test("JavaScript that is loaded again leaves the SDK as it is, and the next Chime gets it", async () => {
  const world = createWorld({ timers: "real" });

  await world.chime.start();
  world.chime.dispose();

  const next = new Chime({ adapter: world.adapter, schema });
  const handled: string[] = [];

  next.interactions.consume(
    ({ data }) => {
      handled.push(data.conversation.id);
    },
    { ready: true },
  );

  expect(await next.start()).toEqual({ status: "active" });
  world.mock.press({ type: "message", data: { conversation: { id: "c1" } } });
  await settleMicrotasks();

  expect(handled).toEqual(["c1"]);
  next.dispose();
});
