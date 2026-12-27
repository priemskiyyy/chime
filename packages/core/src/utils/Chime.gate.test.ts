import { createMockAdapter } from "src/mock/createMockAdapter";
import type { LocalNotificationRequest } from "src/types/LocalNotificationRequest";
import type { PermissionState } from "src/types/PermissionState";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, observation } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { noop } from "src/utils/common/noop";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

afterEach(() => vi.useRealTimers());

const state = (
  authorization: PermissionState["authorization"],
): PermissionState => ({
  authorization,
  canAsk: authorization === "not-determined" ? "yes" : "no",
  settings: {
    alert: authorization === "denied" ? "disabled" : "enabled",
    sound: authorization === "denied" ? "disabled" : "enabled",
    badge: authorization === "denied" ? "disabled" : "enabled",
  },
});

const note = (id: string): LocalNotificationRequest<typeof schema> => ({
  id,
  type: "message",
  data: { conversation: { id: "a" } },
  content: { title: id },
});

const later = (id: string) => ({
  ...note(id),
  trigger: { at: 5_000 },
});

const setup = async (
  authorization: PermissionState["authorization"] = "denied",
) => {
  const mock = createMockAdapter();
  const read = vi.fn(() => Promise.resolve(state(authorization)));

  mock.controls.permission = read;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    now: () => 1_000,
    diagnostics: { history: 10 },
  });

  await client.start();
  await flushMicrotasks();

  return { mock, read, client };
};

test("a denied permission fails display with PERMISSION_REQUIRED, and the SDK is never called", async () => {
  const { mock, client } = await setup();

  expect(await client.display(note("one"))).toMatchObject({
    status: "failed",
    error: {
      code: "PERMISSION_REQUIRED",
      operation: "display",
      outcome: "not-started",
    },
  });
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a denied permission fails schedule with PERMISSION_REQUIRED, and the SDK is never called", async () => {
  const { mock, client } = await setup();

  expect(await client.schedule(later("one"))).toMatchObject({
    status: "failed",
    error: {
      code: "PERMISSION_REQUIRED",
      operation: "schedule",
      outcome: "not-started",
    },
  });
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a denied permission fails a notification the foreground policy presents, and records presentation.failed", async () => {
  const mock = createMockAdapter();

  mock.controls.permission = () => Promise.resolve(state("denied"));

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 10 },
    foreground: () => ({ action: "present" }),
  });

  await client.start();
  await flushMicrotasks();
  mock.foreground(observation({ presentation: "application-controlled" }));
  await flushMicrotasks();
  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  expect(
    client.diagnostics
      .get()
      .history.filter((entry) => entry.code === "presentation.failed"),
  ).toHaveLength(1);
  client.dispose();
});

test("a denied permission fails context.present in a background handler that never started the Chime", async () => {
  const mock = createMockAdapter();

  mock.controls.permission = () => Promise.resolve(state("denied"));

  const client = new Chime({ adapter: mock.adapter, schema });
  const results: unknown[] = [];

  await client.registerBackgroundHandler(async (_event, context) => {
    results.push(await context.present({ title: "New message" }));
  });
  await mock.background(
    observation({ presentation: "application-controlled" }),
  );
  await flushMicrotasks();

  expect(results).toMatchObject([
    {
      status: "failed",
      error: { code: "PERMISSION_REQUIRED", operation: "presentation" },
    },
  ]);
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a denied snapshot is read again before it blocks, so a person who flipped the switch is not blocked by a stale one", async () => {
  const { mock, read, client } = await setup();
  const changes = vi.fn<() => void>();

  client.permissions.subscribe(changes);
  read.mockImplementation(() => Promise.resolve(state("authorized")));

  expect(await client.display(note("one"))).toMatchObject({
    status: "submitted",
  });
  expect(read).toHaveBeenCalledTimes(2);
  expect(mock.submissions.map(({ ref }) => ref.id)).toEqual(["one"]);
  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "authorized",
  });
  expect(changes).toHaveBeenCalled();
  client.dispose();
});

test("an authorized snapshot is not trusted: each command reads the permission again before it submits", async () => {
  const { mock, read, client } = await setup("authorized");

  expect(await client.display(note("one"))).toMatchObject({
    status: "submitted",
  });
  expect(await client.schedule(later("two"))).toMatchObject({
    status: "submitted",
  });
  expect(read).toHaveBeenCalledTimes(3);
  expect(mock.submissions).toHaveLength(2);
  client.dispose();
});

test("a command made while the first read is still pending waits for that one read, with no second native read", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<PermissionState>();
  const read = vi.fn(() => held.promise);

  mock.controls.permission = read;

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  const pending = client.display(note("one"));

  await flushMicrotasks();

  expect(client.permissions.get().status).toBe("uninitialized");
  expect(mock.submissions).toEqual([]);

  held.resolve(state("denied"));

  expect(await pending).toMatchObject({
    status: "failed",
    error: { code: "PERMISSION_REQUIRED" },
  });
  expect(read).toHaveBeenCalledOnce();
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a command that waited for the first read is submitted when that read says authorized", async () => {
  const mock = createMockAdapter();
  const held = createDeferred<PermissionState>();
  const read = vi.fn(() => held.promise);

  mock.controls.permission = read;

  const client = new Chime({ adapter: mock.adapter, schema });

  await client.start();

  const pending = client.display(note("one"));

  held.resolve(state("authorized"));

  expect(await pending).toMatchObject({ status: "submitted" });
  expect(read).toHaveBeenCalledOnce();
  client.dispose();
});

test("a read that fails is not a denial: a stale denied snapshot and a never-read one both submit", async () => {
  const { mock, read, client } = await setup();

  read.mockImplementation(() => Promise.reject(new Error("secret token")));

  expect(await client.display(note("one"))).toMatchObject({
    status: "submitted",
  });
  expect(client.permissions.get()).toMatchObject({
    status: "error",
    authorization: "denied",
  });

  const fresh = createMockAdapter();

  fresh.controls.permission = () => Promise.reject(new Error("secret token"));

  const second = new Chime({ adapter: fresh.adapter, schema });

  await second.start();

  expect(await second.display(note("two"))).toMatchObject({
    status: "submitted",
  });
  expect(mock.submissions).toHaveLength(1);
  expect(fresh.submissions).toHaveLength(1);
  client.dispose();
  second.dispose();
});

test("a read that does not answer within the gate's bound is not a denial: the command is submitted after 3 seconds, and the snapshot records the failure when the read gives up", async () => {
  vi.useFakeTimers();

  const { mock, read, client } = await setup();

  read.mockImplementation(() => new Promise(() => {}));

  const pending = client.display(note("one"), { timeout: 60_000 });
  const settled = vi.fn();

  pending.then(settled).catch(() => undefined);
  await vi.advanceTimersByTimeAsync(2_999);

  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);

  expect(await pending).toMatchObject({ status: "submitted" });
  expect(mock.submissions).toHaveLength(1);
  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "denied",
  });
  await vi.advanceTimersByTimeAsync(7_000);

  expect(client.permissions.get()).toMatchObject({ status: "error" });
  client.dispose();
});

test("a schedule and a presentation are bounded the same way", async () => {
  vi.useFakeTimers();

  const { mock, read, client } = await setup("authorized");

  read.mockImplementation(() => new Promise(() => {}));

  const pending = client.schedule(later("one"), { timeout: 60_000 });

  await vi.advanceTimersByTimeAsync(3_000);

  expect(await pending).toMatchObject({ status: "submitted" });
  expect(mock.submissions).toHaveLength(1);
  client.dispose();
});

test("a display whose permission is unchanged publishes no permission snapshot", async () => {
  const { mock, client } = await setup("authorized");
  const changes = vi.fn<() => void>();

  client.permissions.subscribe(changes);

  for (const id of ["one", "two", "three"]) {
    expect(await client.display(note(id))).toMatchObject({
      status: "submitted",
    });
  }

  expect(changes).not.toHaveBeenCalled();
  expect(mock.submissions).toHaveLength(3);
  client.dispose();
});

test("a display that finds the permission changed publishes once, and the same answer again publishes nothing", async () => {
  const { read, client } = await setup("authorized");
  const seen: string[] = [];

  client.permissions.subscribe(() => {
    seen.push(client.permissions.get().authorization);
  });
  read.mockImplementation(() => Promise.resolve(state("denied")));
  await client.display(note("one"));
  await client.display(note("two"));
  read.mockImplementation(() => Promise.resolve(state("authorized")));
  await client.display(note("three"));
  await client.display(note("four"));

  expect(seen).toEqual(["denied", "authorized"]);
  client.dispose();
});

test("a command that reads any changed part of the permission publishes it, one part at a time", async () => {
  const { read, client } = await setup("authorized");
  const seen: string[] = [];

  client.permissions.subscribe(() => {
    const { authorization, canAsk, settings } = client.permissions.get();

    seen.push(
      [
        authorization,
        canAsk,
        settings.alert,
        settings.sound,
        settings.badge,
      ].join("/"),
    );
  });

  const steps: PermissionState[] = [
    {
      authorization: "authorized",
      canAsk: "no",
      settings: { alert: "disabled", sound: "enabled", badge: "enabled" },
    },
    {
      authorization: "authorized",
      canAsk: "no",
      settings: { alert: "disabled", sound: "disabled", badge: "enabled" },
    },
    {
      authorization: "authorized",
      canAsk: "no",
      settings: { alert: "disabled", sound: "disabled", badge: "disabled" },
    },
    {
      authorization: "authorized",
      canAsk: "unknown",
      settings: { alert: "disabled", sound: "disabled", badge: "disabled" },
    },
    {
      authorization: "provisional",
      canAsk: "unknown",
      settings: { alert: "disabled", sound: "disabled", badge: "disabled" },
    },
  ];

  for (const [index, step] of steps.entries()) {
    read.mockImplementation(() => Promise.resolve(step));
    await client.display(note(`n${index}`));
  }

  expect(seen).toEqual([
    "authorized/no/disabled/enabled/enabled",
    "authorized/no/disabled/disabled/enabled",
    "authorized/no/disabled/disabled/disabled",
    "authorized/unknown/disabled/disabled/disabled",
    "provisional/unknown/disabled/disabled/disabled",
  ]);
  client.dispose();
});

test("a command's read after a failed one restores the ready snapshot, even when nothing else changed", async () => {
  const { read, client } = await setup("authorized");

  read.mockImplementation(() => Promise.reject(new Error("secret token")));
  await client.display(note("one"));

  expect(client.permissions.get()).toMatchObject({ status: "error" });
  read.mockImplementation(() => Promise.resolve(state("authorized")));
  await client.display(note("two"));

  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "authorized",
    error: null,
  });
  client.dispose();
});

test("an explicit refresh with nothing changed still publishes and stamps when it read", async () => {
  const mock = createMockAdapter();
  let clock = 1_000;
  const client = new Chime({ adapter: mock.adapter, schema, now: () => clock });

  await client.start();
  await flushMicrotasks();

  const seen: [boolean, number | undefined][] = [];

  client.permissions.subscribe(() => {
    const { refreshing, checked } = client.permissions.get();

    seen.push([refreshing, checked?.at]);
  });
  clock = 5_000;
  await client.permissions.refresh();

  expect(seen).toEqual([
    [true, 1_000],
    [false, 5_000],
  ]);
  client.dispose();
});

test("an explicit refresh that joins the read a command started still shows and stamps it", async () => {
  const mock = createMockAdapter();
  let clock = 1_000;
  const client = new Chime({ adapter: mock.adapter, schema, now: () => clock });

  await client.start();
  await flushMicrotasks();

  const held = createDeferred<PermissionState>();

  mock.controls.permission = () => held.promise;

  const seen: [boolean, number | undefined][] = [];

  client.permissions.subscribe(() => {
    const { refreshing, checked } = client.permissions.get();

    seen.push([refreshing, checked?.at]);
  });

  const display = client.display(note("one"));

  await flushMicrotasks();
  expect(seen).toEqual([]);

  const refresh = client.permissions.refresh();

  clock = 5_000;
  held.resolve(state("authorized"));
  await Promise.all([display, refresh]);

  expect(seen).toEqual([
    [true, 1_000],
    [false, 5_000],
  ]);
  client.dispose();
});

test("provisional, ephemeral, not-determined and unknown authorization are submitted", async () => {
  for (const authorization of [
    "provisional",
    "ephemeral",
    "not-determined",
    "unknown",
  ] satisfies PermissionState["authorization"][]) {
    const { mock, client } = await setup(authorization);

    expect(await client.display(note("one"))).toMatchObject({
      status: "submitted",
    });
    expect(await client.schedule(later("two"))).toMatchObject({
      status: "submitted",
    });
    expect(mock.submissions).toHaveLength(2);
    client.dispose();
  }
});

test("only the authorization blocks: an authorized permission whose alert setting is disabled is submitted", async () => {
  const mock = createMockAdapter();

  mock.controls.permission = () =>
    Promise.resolve({
      ...state("authorized"),
      settings: { alert: "disabled", sound: "disabled", badge: "disabled" },
    });

  const client = new Chime({ adapter: mock.adapter, schema, now: () => 1_000 });

  await client.start();
  await flushMicrotasks();

  expect(await client.display(note("one"))).toMatchObject({
    status: "submitted",
  });
  expect(await client.schedule(later("two"))).toMatchObject({
    status: "submitted",
  });
  expect(mock.submissions).toHaveLength(2);
  client.dispose();
});

test("an adapter that declares no permission read is never gated", async () => {
  const submitted: string[] = [];

  const client = new Chime({
    adapter: createNotificationAdapter({
      native: {},
      descriptor: {
        id: "plain",
        operations: ["display"],
        resources: [],
        actions: { foreground: true, background: true, text: false },
      },
      acquire: () => ({
        ports: {
          display: (request) => {
            submitted.push(request.ref.id);

            return Promise.resolve({ status: "accepted", value: request.ref });
          },
        },
        ready: Promise.resolve(),
      }),
    }),
    schema,
  });

  await client.start();

  expect(client.permissions.get().status).toBe("unsupported");
  expect(await client.display(note("one"))).toMatchObject({
    status: "submitted",
  });
  expect(submitted).toEqual(["one"]);
  client.dispose();
});

test("an open permission prompt is undecided: the command is submitted without waiting for the person", async () => {
  const { mock, read, client } = await setup();
  const prompt = createDeferred<PermissionState>();

  read.mockImplementation(() => prompt.promise);

  const request = client.permissions.request();

  expect(await client.display(note("one"))).toMatchObject({
    status: "submitted",
  });
  expect(await client.schedule(later("two"))).toMatchObject({
    status: "submitted",
  });
  expect(mock.submissions).toHaveLength(2);

  prompt.resolve(state("authorized"));
  await request;

  expect(client.permissions.get().authorization).toBe("authorized");
  client.dispose();
});

test("a prompt that opens while the gate waits makes the command undecided, and it is submitted", async () => {
  const { mock, read, client } = await setup();
  const held = createDeferred<PermissionState>();
  const prompt = createDeferred<PermissionState>();

  read
    .mockImplementationOnce(() => held.promise)
    .mockImplementationOnce(() => prompt.promise);

  const pending = client.display(note("one"));

  await flushMicrotasks();

  const request = client.permissions.request();

  held.resolve(state("denied"));

  expect(await pending).toMatchObject({ status: "submitted" });
  expect(mock.submissions).toHaveLength(1);

  prompt.resolve(state("authorized"));
  await request;
  client.dispose();
});

test("a gated command ahead of one for the same id finishes first, and the next one reads again", async () => {
  const { mock, read, client } = await setup();
  const held = createDeferred<PermissionState>();
  const log: string[] = [];

  read
    .mockImplementationOnce(() => held.promise)
    .mockImplementation(() => Promise.resolve(state("authorized")));

  const first = client.display(note("one")).then((result) => {
    log.push(`first ${result.status}`);
  });

  const second = client.display(note("one")).then((result) => {
    log.push(`second ${result.status}`);
  });

  await flushMicrotasks();

  expect(log).toEqual([]);

  held.resolve(state("denied"));
  await Promise.all([first, second]);

  expect(log).toEqual(["first failed", "second submitted"]);
  expect(read).toHaveBeenCalledTimes(3);
  expect(mock.submissions).toHaveLength(1);
  client.dispose();
});

test("a read that hangs past the operation deadline fails the call as TIMEOUT, not started, and the SDK is never called", async () => {
  vi.useFakeTimers();

  const { mock, read, client } = await setup();

  read.mockImplementation(() => new Promise(() => {}));

  const pending = client.display(note("one"), { timeout: 50 });

  await vi.advanceTimersByTimeAsync(50);

  expect(await pending).toMatchObject({
    status: "failed",
    error: {
      code: "TIMEOUT",
      operation: "native.submit",
      outcome: "not-started",
    },
  });
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a caller that aborts while the gate waits is cancelled, and the SDK is never called", async () => {
  const { mock, read, client } = await setup();
  const held = createDeferred<PermissionState>();
  const controller = new AbortController();

  read.mockImplementation(() => held.promise);

  const pending = client.display(note("one"), { signal: controller.signal });

  await flushMicrotasks();
  controller.abort();

  expect(await pending).toMatchObject({
    status: "failed",
    error: { code: "CANCELLED", outcome: "not-started" },
  });
  held.resolve(state("authorized"));
  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("dismissing, cancelling and the badge are not gated by a denied permission", async () => {
  const { mock, client } = await setup();

  expect(await client.displayed.dismiss("one")).toMatchObject({
    status: "submitted",
  });
  expect(await client.scheduled.cancel("one")).toMatchObject({
    status: "submitted",
  });
  expect(await client.badge.set(2)).toMatchObject({ status: "ready" });
  expect(mock.submissions).toEqual([]);
  client.dispose();
});

test("a gate waiting on a read that a request superseded proceeds with the request, not after the hung read's own timeout", async () => {
  vi.useFakeTimers();

  const { mock, read, client } = await setup();
  const prompt = createDeferred<PermissionState>();
  const settled = vi.fn();

  read
    .mockImplementationOnce(() => new Promise(() => {}))
    .mockImplementationOnce(() => prompt.promise);

  const pending = client.display(note("one")).then((result) => {
    settled(result.status);
  });

  await flushMicrotasks();

  const request = client.permissions.request();

  prompt.resolve(state("authorized"));
  await request;
  await flushMicrotasks();

  expect(settled).toHaveBeenCalledExactlyOnceWith("submitted");
  expect(mock.submissions).toHaveLength(1);
  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "authorized",
  });
  expect(read).toHaveBeenCalledTimes(3);
  await pending;
  client.dispose();
});

test("a prompt that the adapter cannot show, asked at any moment beside a command, turns no older denial into a refusal", async () => {
  const askAfter = async (turns: number) => {
    const read = vi.fn(() => Promise.resolve(state("denied")));

    const client = new Chime({
      adapter: createNotificationAdapter({
        native: {},
        descriptor: {
          id: "no-prompt",
          operations: ["permission.read", "display"],
          resources: [],
          actions: { foreground: false, background: false, text: false },
        },
        acquire: () => ({
          ports: {
            permissions: { read },
            display: ({ ref }) =>
              Promise.resolve({ status: "accepted", value: ref }),
          },
          ready: Promise.resolve(),
        }),
      }),
      schema,
    });

    await client.start();
    await client.permissions.refresh();
    read.mockResolvedValue(state("authorized"));

    const shown = client.display(note("one"));

    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }

    client.permissions.request().catch(noop);

    const { status } = await shown;

    client.dispose();

    return status;
  };

  const moments = Array.from({ length: 30 }, (_, turns) => turns);

  expect(await Promise.all(moments.map(askAfter))).toEqual(
    moments.map(() => "submitted"),
  );
});

test("a superseded read that settles late does not undo the request's answer", async () => {
  const { read, client } = await setup();
  const late = createDeferred<PermissionState>();
  const prompt = createDeferred<PermissionState>();

  read
    .mockImplementationOnce(() => late.promise)
    .mockImplementationOnce(() => prompt.promise);

  const refresh = client.permissions.refresh();
  const request = client.permissions.request();

  await refresh;
  prompt.resolve(state("authorized"));
  await request;
  late.resolve(state("denied"));
  await flushMicrotasks();

  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "authorized",
  });
  client.dispose();
});

const watch = async () => {
  const mock = createMockAdapter();
  const read = vi.fn(mock.controls.permission);

  mock.controls.permission = read;

  const client = new Chime({ adapter: mock.adapter, schema, now: () => 1_000 });

  await client.start();
  await flushMicrotasks();
  read.mockClear();

  return { mock, read, client };
};

test("a grant that the person revoked in Settings blocks the next command, and the snapshot follows", async () => {
  const { mock, client } = await watch();

  expect(client.permissions.get().authorization).toBe("authorized");
  mock.permission.set("denied");

  expect(await client.display(note("one"))).toMatchObject({
    status: "failed",
    error: { code: "PERMISSION_REQUIRED", outcome: "not-started" },
  });
  expect(mock.submissions).toEqual([]);
  expect(client.permissions.get()).toMatchObject({
    status: "ready",
    authorization: "denied",
  });
  client.dispose();
});

test("every flip in Settings is seen by the next command: refused, submitted, refused, submitted", async () => {
  const { mock, client } = await watch();
  const outcomes: string[] = [];

  for (const [index, flip] of [
    "denied",
    "authorized",
    "denied",
    "authorized",
  ].entries()) {
    mock.permission.set(flip === "denied" ? "denied" : "authorized");

    const result = await client.display(note(`flip-${index}`));

    outcomes.push(`${result.status} ${client.permissions.get().authorization}`);
  }

  expect(outcomes).toEqual([
    "failed denied",
    "submitted authorized",
    "failed denied",
    "submitted authorized",
  ]);
  expect(mock.submissions.map(({ ref }) => ref.id)).toEqual([
    "flip-1",
    "flip-3",
  ]);
  client.dispose();
});

test("commands issued together share one native permission read", async () => {
  const { mock, read, client } = await watch();

  const results = await Promise.all([
    client.display(note("one")),
    client.display(note("two")),
    client.schedule(later("three")),
  ]);

  expect(results.map(({ status }) => status)).toEqual([
    "submitted",
    "submitted",
    "submitted",
  ]);
  expect(read).toHaveBeenCalledOnce();
  expect(mock.submissions).toHaveLength(3);
  client.dispose();
});

test("commands made one after another each cost one native read, authorized or not", async () => {
  const { read, client } = await watch();

  await client.display(note("one"));
  await client.display(note("two"));
  await client.schedule(later("three"));

  expect(read).toHaveBeenCalledTimes(3);
  client.dispose();
});

test("a notification the foreground policy presents is gated by a fresh read too", async () => {
  const mock = createMockAdapter({ schema });

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    diagnostics: { history: 10 },
    foreground: () => ({ action: "present", content: { title: "Hello" } }),
  });

  await client.start();
  await flushMicrotasks();
  mock.permission.set("denied");
  mock.receive({
    type: "message",
    data: { conversation: { id: "a" } },
    presentation: "application-controlled",
  });
  await flushMicrotasks();
  await flushMicrotasks();

  expect(mock.submissions).toEqual([]);
  expect(
    client.diagnostics
      .get()
      .history.filter((entry) => entry.code === "presentation.failed"),
  ).toHaveLength(1);
  client.dispose();
});
