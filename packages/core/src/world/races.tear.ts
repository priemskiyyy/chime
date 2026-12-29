import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { checkTrace } from "src/world/oracles/checkTrace.fixture";
import { KNOWN_BUGS } from "src/world/oracles/knownBugs.fixture";
import { KNOWN_LIMITS } from "src/world/oracles/knownLimits.fixture";
import { createScriptRun } from "src/world/runner/createScriptRun.fixture";
import { finishScript } from "src/world/runner/finale/finishScript.fixture";
import { listenToChime } from "src/world/runner/listenToChime.fixture";
import { observeRuntime } from "src/world/runner/observeRuntime.fixture";
import { settleMicrotasks } from "src/world/runner/settleMicrotasks.fixture";
import { applyStep } from "src/world/steps/applyStep.fixture";
import type { CallKind } from "src/world/types/CallKind";
import type { ScriptRun } from "src/world/types/ScriptRun";
import type { WorldStep } from "src/world/types/WorldStep";

/*
 * What meets in one moment: the press that opens the app and a start that fails, a press and a
 * sign-out, a token that changes while it is registered. The SDK answers when the story says so.
 *
 * `world.orders.test.ts` plays every short story with the same promises. This one plays long ones of
 * only these steps, and Tear shortens what fails.
 */

type Move = { step: WorldStep; then: "settle" | "continue" } | { step: null };
type Phone = { run: ScriptRun; index: number; isOver: boolean };

const observe = ({ run, isOver }: Phone) => {
  const { trace, world } = run;

  const broken = checkTrace(trace).filter(
    ({ kind }) =>
      !(kind in KNOWN_LIMITS) &&
      !(kind in KNOWN_BUGS) &&
      // A command may wait as long as its story goes on.
      (isOver || kind !== "command.never-resolved"),
  );

  return {
    broken: broken.map(({ kind, message }) => `${kind}: ${message}`).join("\n"),
    isOver,
    isLaunched: trace.deliveries.some(({ how }) => how === "launch"),
    isFailed: world.chime.status.get().state === "failed",
    isStopped: trace.handlerCalls.some(({ aborted }) => aborted !== null),
    isDropped: trace.leavings.some(({ queued }) => queued.length > 0),
    isRotated: trace.changes.some(
      ({ what, cause }) => what === "token" && cause === "notify",
    ),
  };
};

const phone = host<Phone, Move, null, ReturnType<typeof observe>>({
  open: () => {
    const run = createScriptRun({
      mode: "real",
      unhandled: [],
      reaction: null,
    });

    listenToChime(run);

    return { run, index: 0, isOver: false };
  },
  act: async (app, move) => {
    const { run } = app;

    if (move.step === null) {
      await settleMicrotasks();
      await finishScript(run, app.index);
      app.isOver = true;

      return null;
    }

    applyStep(run, move.step, app.index);
    app.index += 1;

    if (move.then === "settle") {
      await settleMicrotasks();
      observeRuntime(run, app.index);
    }

    return null;
  },
  observe,
  close: ({ run }) => {
    run.world.releaseAll();
    run.world.chime.dispose();
  },
});

const HELD: CallKind[] = [
  "initial",
  "ready",
  "push",
  "permission-read",
  "handler",
];

const STEPS: { step: WorldStep; weight: number }[] = [
  { step: { kind: "launch" }, weight: 6 },
  { step: { kind: "start" }, weight: 10 },
  { step: { kind: "press" }, weight: 8 },
  { step: { kind: "act" }, weight: 3 },
  { step: { kind: "late-press" }, weight: 2 },
  { step: { kind: "consume", ready: true, scope: "ann" }, weight: 6 },
  { step: { kind: "consume", ready: true, scope: "bob" }, weight: 6 },
  { step: { kind: "consumer", ready: false, scope: "ann" }, weight: 2 },
  { step: { kind: "consumer", ready: true, scope: "bob" }, weight: 3 },
  { step: { kind: "sign-out" }, weight: 6 },
  { step: { kind: "retry" }, weight: 2 },
  { step: { kind: "second" }, weight: 1 },
  { step: { kind: "push.register" }, weight: 6 },
  { step: { kind: "push.refresh" }, weight: 3 },
  { step: { kind: "token", value: "token-1", notify: true }, weight: 4 },
  { step: { kind: "token", value: "token-2", notify: true }, weight: 4 },
  { step: { kind: "token", value: "token-3", notify: false }, weight: 2 },
  { step: { kind: "display" }, weight: 2 },
  { step: { kind: "dispose" }, weight: 1 },
  {
    step: { kind: "execution", phase: "foreground", interaction: "available" },
    weight: 4,
  },
  {
    step: {
      kind: "execution",
      phase: "foreground",
      interaction: "unavailable",
    },
    weight: 2,
  },
  {
    step: {
      kind: "execution",
      phase: "background",
      interaction: "unavailable",
    },
    weight: 4,
  },
  { step: { kind: "mode", target: "ready", mode: "reject" }, weight: 2 },
  ...HELD.flatMap((target): { step: WorldStep; weight: number }[] => [
    { step: { kind: "mode", target, mode: "hold" }, weight: 3 },
    { step: { kind: "mode", target, mode: "ok" }, weight: 2 },
    { step: { kind: "release", target, order: "first" }, weight: 4 },
    { step: { kind: "release", target, order: "last" }, weight: 2 },
  ]),
];

const MOVES = [
  ...STEPS.flatMap(({ step, weight }) => [
    choice<Move>({ step, then: "settle" }, weight * 2),
    choice<Move>({ step, then: "continue" }, weight),
  ]),
  // The world calms down, and only then a press that nobody handled is a lost one.
  choice<Move>({ step: null }, 12),
];

export default test<Move, undefined, { phone: typeof phone }>({
  id: "what-meets-in-one-moment",
  description:
    "A press, a sign-out, a start and a token that meet, with an SDK that answers late, in any order: every promise of the docs holds after each step.",
  maxSteps: 40,
  hosts: { phone },
  cover: {
    "a press opened the app": 10,
    "a start failed": 2,
    "a handler was stopped": 2,
    "a sign-out dropped a press": 2,
    "a token changed": 10,
    "the story came to its end": 40,
  },
  choices: ({ snapshots }) => {
    if (snapshots.phone.isOver) {
      return [];
    }

    return MOVES;
  },
  act: ({ hosts }, move) => {
    hosts.phone.send(move);
  },
  check: (world) => {
    const seen = world.snapshots.phone;

    if (seen.isLaunched) {
      world.collect("a press opened the app");
    }

    if (seen.isFailed) {
      world.collect("a start failed");
    }

    if (seen.isStopped) {
      world.collect("a handler was stopped");
    }

    if (seen.isDropped) {
      world.collect("a sign-out dropped a press");
    }

    if (seen.isRotated) {
      world.collect("a token changed");
    }

    if (seen.isOver) {
      world.collect("the story came to its end");
    }

    assert(seen.broken === "", `every promise holds, and not:\n${seen.broken}`);
  },
});
