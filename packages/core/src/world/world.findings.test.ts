import { expect, test } from "vitest";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { LocalNotificationRequest } from "src/types/LocalNotificationRequest";
import { Chime } from "src/utils/Chime";
import { createWorld } from "src/world/fake/createWorld.fixture";
import { checkTrace } from "src/world/oracles/checkTrace.fixture";
import { KNOWN_LIMITS } from "src/world/oracles/knownLimits.fixture";
import { replay } from "src/world/replay.fixture";
import { runScript } from "src/world/runner/runScript.fixture";
import { schema } from "src/world/schema.fixture";
import { overlap } from "src/world/script/overlap.fixture";
import { settle } from "src/world/script/settle.fixture";
import { getCommandOutcome } from "src/world/trace/commands/getCommandOutcome.fixture";

const note = (id: string): LocalNotificationRequest<typeof schema> => ({
  id,
  type: "message",
  data: { conversation: { id: "c1" } },
  content: { title: id },
});

const flush = async () => {
  for (let turn = 0; turn < 50; turn += 1) {
    await Promise.resolve();
  }
};

const started = async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });

  await chime.start();
  await flush();

  return { mock, chime };
};

const refused = { status: "failed", error: { code: "PERMISSION_REQUIRED" } };

test("the gate reads the world: a display after Settings turned notifications off is refused, not decided from the authorized snapshot", async () => {
  const { mock, chime } = await started();

  expect(chime.permissions.get().authorization).toBe("authorized");
  mock.permission.set("denied");
  expect(await chime.display(note("a"))).toMatchObject(refused);
  expect(mock.submissions).toEqual([]);
  chime.dispose();
});

test("a permissions.request made while the gate is reading does not make display trust the stale snapshot", async () => {
  const { mock, chime } = await started();

  mock.permission.set("denied");

  const shown = chime.display(note("a"));
  const asked = chime.permissions.request();

  expect(await shown).toMatchObject(refused);
  expect(mock.submissions).toEqual([]);
  await asked;
  chime.dispose();
});

test("a schedule made with a request right behind it is refused when the world said denied", async () => {
  const { trace, found } = await replay([
    settle({ kind: "start" }),
    settle({ kind: "permission", value: "denied" }),
    overlap({ kind: "schedule", delay: 500 }),
    settle({ kind: "permissions.request" }),
  ]);

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 2, "schedule")?.code).toBe(
    "PERMISSION_REQUIRED",
  );
  expect(trace.calls.filter(({ op }) => op === "schedule")).toEqual([]);
});

test("guards run before joining a flight: a request after dispose resolves DISPOSED, not the snapshot of the flight it would join", async () => {
  const { chime } = await started();

  const first = chime.permissions.request();

  chime.dispose();
  expect(await chime.permissions.request()).toMatchObject({
    status: "error",
    error: { code: "DISPOSED" },
  });
  await first;
});

test("guards run before joining a flight: a refresh before any start is refused although the background handler began a read", async () => {
  const { trace, found } = await replay([
    settle({ kind: "mode", target: "permission-read", mode: "hold" }),
    settle({ kind: "register-background", present: true }),
    settle({ kind: "background" }),
    settle({ kind: "permissions.refresh" }),
  ]);

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 3, "permissions.refresh")).toMatchObject({
    status: "error",
    code: "RUNTIME_NOT_STARTED",
  });
});

test("a command made in the tick before a start that fails resolves the start's error code", async () => {
  const { trace, found } = await replay([
    settle({ kind: "mode", target: "ready", mode: "reject" }),
    overlap({ kind: "badge.set", value: 0 }),
    settle({ kind: "start" }),
  ]);

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 1, "badge.set")?.code).toBe(
    "NATIVE_REJECTION",
  );
  expect(trace.calls.filter(({ op }) => op === "badge.set")).toEqual([]);
});

test("a refresh that succeeds while a badge write is rejected reaches badge.get()", async () => {
  const world = createWorld({ timers: "real" });

  await world.chime.start();
  await flush();
  world.setMode("badge-set", "reject");

  const writing = world.chime.badge.set(0);
  const reading = world.chime.badge.refresh();

  await flush();
  expect(await reading).toEqual({ status: "ready", value: 0 });
  expect(await writing).toMatchObject({ status: "failed" });
  expect(world.chime.badge.get()).toMatchObject({
    status: "ready",
    value: 0,
    error: null,
    refreshing: false,
  });
  world.chime.dispose();
});

test("a display is never refused from a snapshot taken while a prompt was open", async () => {
  const trace = await runScript(
    [
      settle({ kind: "start" }),
      settle({ kind: "permission", value: "denied" }),
      settle({ kind: "permissions.refresh" }),
      settle({ kind: "permission", value: "authorized" }),
      settle({ kind: "mode", target: "permission-request", mode: "reject" }),
      overlap({ kind: "display" }),
      settle({ kind: "permissions.request" }),
    ],
    { timers: "real" },
  );

  const found = checkTrace(trace).filter(({ kind }) => !(kind in KNOWN_LIMITS));

  expect(found).toEqual([]);
  expect(getCommandOutcome(trace, 5, "display")?.status).toBe("submitted");
});
