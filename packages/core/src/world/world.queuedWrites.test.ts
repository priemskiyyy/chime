import { expect, test } from "vitest";

import { checkCommandOutcomes } from "src/world/oracles/results/checkCommandOutcomes.fixture";
import { replay } from "src/world/replay.fixture";
import { overlap } from "src/world/script/overlap.fixture";
import { settle } from "src/world/script/settle.fixture";
import { getCommandOutcome } from "src/world/trace/commands/getCommandOutcome.fixture";
import type { ScriptEntry } from "src/world/types/ScriptEntry";
import type { SdkCall } from "src/world/types/SdkCall";

const queuedWrites: ScriptEntry[] = [
  settle({ kind: "start" }),
  settle({ kind: "mode", target: "badge-set", mode: "hold" }),
  settle({ kind: "badge.set", value: 1 }),
  settle({ kind: "badge.set", value: 0 }),
  settle({ kind: "badge.set", value: 0 }),
  settle({ kind: "release", target: "all", order: "first" }),
  settle({ kind: "mode", target: "badge-set", mode: "reject" }),
  settle({ kind: "release", target: "badge-set", order: "first" }),
];

test("a queued badge write is judged by its own SDK call: the write behind two accepted ones is rejected by the world and fails", async () => {
  const { trace, found } = await replay(queuedWrites);

  expect(found).toEqual([]);
  expect(
    trace.calls.flatMap(({ op, command, outcome }) => {
      if (op !== "badge.set") {
        return [];
      }

      return [{ command, outcome }];
    }),
  ).toEqual([
    { command: 2, outcome: "ok" },
    { command: 3, outcome: "ok" },
    { command: 4, outcome: "rejected" },
  ]);
  expect(getCommandOutcome(trace, 2, "badge.set")).toMatchObject({
    status: "ready",
    badge: 1,
  });
  expect(getCommandOutcome(trace, 3, "badge.set")).toMatchObject({
    status: "ready",
    badge: 0,
  });
  expect(getCommandOutcome(trace, 4, "badge.set")).toMatchObject({
    status: "failed",
    code: "NATIVE_REJECTION",
  });
});

test("a failed badge write whose own SDK call the world accepted is still flagged", async () => {
  const { trace } = await replay(queuedWrites);

  const calls = trace.calls.map((call): SdkCall => {
    if (call.command !== 4) {
      return call;
    }

    return { ...call, outcome: "ok" };
  });

  expect(
    checkCommandOutcomes({ ...trace, calls }).map(({ kind }) => kind),
  ).toContain("result.failed-despite-accepted");
});

test("a badge refresh is judged by its own SDK read: one the world rejected fails although the read made right behind it was accepted", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    settle({ kind: "mode", target: "badge-read", mode: "reject" }),
    overlap({ kind: "badge.refresh" }),
    overlap({ kind: "mode", target: "badge-read", mode: "ok" }),
    settle({ kind: "badge.refresh" }),
  ]);

  expect(found).toEqual([]);
  expect(
    trace.calls.flatMap(({ op, command, outcome }) => {
      if (op !== "badge.read") {
        return [];
      }

      return [{ command, outcome }];
    }),
  ).toEqual([
    { command: 2, outcome: "rejected" },
    { command: 4, outcome: "ok" },
    { command: 9, outcome: "ok" },
  ]);
  expect(getCommandOutcome(trace, 2, "badge.refresh")).toMatchObject({
    status: "failed",
    code: "NATIVE_REJECTION",
  });
  expect(getCommandOutcome(trace, 4, "badge.refresh")?.status).toBe("ready");
});

test("a queued badge write times out with its command's deadline, so a read made then settles it although its SDK call is younger than the timeout", async () => {
  const { trace, found } = await replay(
    [
      settle({ kind: "start" }),
      settle({ kind: "mode", target: "badge-set", mode: "hold" }),
      settle({ kind: "badge.set", value: 1 }),
      settle({ kind: "badge.set", value: 0 }),
      settle({ kind: "clock", advance: 5_000 }),
      settle({ kind: "release", target: "all", order: "first" }),
      settle({ kind: "clock", advance: 5_000 }),
      settle({ kind: "badge.refresh" }),
    ],
    "fake",
  );

  const queued = trace.commands.find(({ index }) => index === 3);

  const write = trace.calls.find(
    ({ op, command }) => op === "badge.set" && command === 3,
  );

  expect(found).toEqual([]);
  expect((write?.clock ?? 0) - (queued?.clock ?? 0)).toBe(5_000);
  expect(getCommandOutcome(trace, 3, "badge.set")).toMatchObject({
    status: "unknown",
    code: "TIMEOUT",
  });
  expect(getCommandOutcome(trace, 7, "badge.refresh")).toMatchObject({
    status: "ready",
    badge: 1,
  });
});

test("a read made when a queued write's deadline passed unlocks later writes, so a write made 15 seconds after the write was queued is no premature unlock", async () => {
  const { trace, found } = await replay(
    [
      settle({ kind: "start" }),
      settle({ kind: "mode", target: "badge-set", mode: "hold" }),
      settle({ kind: "badge.set", value: 1 }),
      settle({ kind: "badge.set", value: 0 }),
      settle({ kind: "clock", advance: 5_000 }),
      settle({ kind: "release", target: "all", order: "first" }),
      settle({ kind: "clock", advance: 5_000 }),
      settle({ kind: "badge.refresh" }),
      settle({ kind: "clock", advance: 5_000 }),
      settle({ kind: "mode", target: "badge-set", mode: "ok" }),
      settle({ kind: "badge.set", value: 2 }),
    ],
    "fake",
  );

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 10, "badge.set")).toMatchObject({
    status: "ready",
    badge: 2,
  });
});
