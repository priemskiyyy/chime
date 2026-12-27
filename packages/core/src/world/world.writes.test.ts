import { replay } from "src/world/replay.fixture";
import { overlap } from "src/world/script/overlap.fixture";
import { settle } from "src/world/script/settle.fixture";
import { getCommandOutcome } from "src/world/trace/commands/getCommandOutcome.fixture";
import { getObservationTick } from "src/world/trace/getObservationTick.fixture";
import { expect, test } from "vitest";

test("commands made while start is in flight wait for it and fail with the start's code when it fails", async () => {
  const { trace, found } = await replay([
    settle({ kind: "mode", target: "ready", mode: "reject" }),
    overlap({ kind: "start" }),
    overlap({ kind: "display" }),
    overlap({ kind: "permissions.request" }),
    settle({ kind: "push.register" }),
  ]);

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 2, "display")?.code).toBe("NATIVE_REJECTION");
  expect(getCommandOutcome(trace, 3, "permissions.request")?.code).toBe(
    "NATIVE_REJECTION",
  );
  expect(getCommandOutcome(trace, 4, "push.register")?.code).toBe(
    "NATIVE_REJECTION",
  );
  expect(
    trace.calls.flatMap(({ op, invoked }) => {
      if (invoked > getObservationTick(trace, 4)) {
        return [];
      }

      return [op];
    }),
  ).toEqual(["ready", "initial"]);
});

test("commands made while start is in flight run once it succeeds", async () => {
  const { trace, found } = await replay([
    settle({ kind: "mode", target: "ready", mode: "hold" }),
    overlap({ kind: "start" }),
    overlap({ kind: "display" }),
    settle({ kind: "release", target: "ready", order: "all" }),
  ]);

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 2, "display")?.status).toBe("submitted");
});

test("a badge write that timed out stays unknown until a later read settles it, then writes go through", async () => {
  const { trace, found } = await replay(
    [
      settle({ kind: "start" }),
      settle({ kind: "mode", target: "badge-set", mode: "hold" }),
      settle({ kind: "badge.set", value: 1 }),
      settle({ kind: "clock", advance: 11_000 }),
      settle({ kind: "badge.set", value: 2 }),
      settle({ kind: "badge.refresh" }),
      settle({ kind: "mode", target: "badge-set", mode: "ok" }),
      settle({ kind: "badge.set", value: 3 }),
    ],
    "fake",
  );

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 2, "badge.set")?.status).toBe("unknown");
  expect(getCommandOutcome(trace, 4, "badge.set")).toMatchObject({
    status: "failed",
    code: "OUTCOME_UNKNOWN",
  });
  expect(getCommandOutcome(trace, 5, "badge.refresh")?.status).toBe("ready");
  expect(getCommandOutcome(trace, 7, "badge.set")).toMatchObject({
    status: "ready",
    badge: 3,
  });
});

test("a read begun before a badge write timed out does not settle it, so the next write is still refused as unknown", async () => {
  const { trace, found } = await replay(
    [
      settle({ kind: "start" }),
      settle({ kind: "mode", target: "badge-set", mode: "hold" }),
      settle({ kind: "mode", target: "badge-read", mode: "hold" }),
      settle({ kind: "badge.set", value: 1 }),
      settle({ kind: "clock", advance: 5_000 }),
      settle({ kind: "badge.refresh" }),
      settle({ kind: "clock", advance: 5_000 }),
      settle({ kind: "release", target: "badge-read", order: "first" }),
      settle({ kind: "mode", target: "badge-set", mode: "ok" }),
      settle({ kind: "badge.set", value: 2 }),
    ],
    "fake",
  );

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 9, "badge.set")).toMatchObject({
    status: "failed",
    code: "OUTCOME_UNKNOWN",
  });
});
