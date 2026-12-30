---
description: "Test code that uses Chime with the mock adapter: assert what was submitted, simulate pushes, presses and replies with typed helpers, drive the interaction consumer, script a slow or failing SDK, and check an adapter you wrote."
---

# Application testing

Chime ships two test tools. Neither needs a device, a provider account or the network.

| Tool                      | From                         | Use it for                                                                  |
| ------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| `createMockAdapter`       | `@priemskiyyy/chime/mock`    | Application code and components: submissions, callbacks, permission, tokens |
| `testNotificationAdapter` | `@priemskiyyy/chime/testing` | Checking that an adapter you wrote keeps the contract                       |

The mock is a test double, not evidence of device behavior: it proves your code reacts correctly to what the SDK would report, not that anything was visible. See the [verification matrix](verification.md).

The examples run on Vitest. The packages are ESM only, so Jest needs a transform setting, see [Jest](#jest).

## The mock

`createMockAdapter({ schema })` returns a scriptable fake SDK. Pass `mock.adapter` to a `Chime` built over the same `schema`, and drive everything else through the other members. The schema is optional: without it, `press` and `act` are absent and `receive` takes only a raw `NativeObservation`.

| Member                     | What it does                                                                                                                                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `adapter`                  | The adapter. It implements every operation, with scheduling, foreground, background and text actions.                                                                                                           |
| `submissions`              | Every request the mock accepted for `display`, `schedule` or a presented data-only message, as the adapter received it: reference, envelope, content, actions.                                                  |
| `receive(delivery)`        | Delivers a push that arrives in the foreground and returns the resolution the `foreground` policy chose. Pass `{ type, data }`, typed by the schema, or a raw `NativeObservation`.                              |
| `press(press)`             | The person taps a notification: `{ type, data }`, typed by the schema.                                                                                                                                          |
| `act(action)`              | The person uses a button: `{ type, data, action, input }`. `input` is required for a text action and refused for any other.                                                                                     |
| `fire(ref or id)`          | Fires a notification you scheduled: it moves to displayed, the local observation the OS would raise reaches the runtime, and the foreground resolution comes back.                                              |
| `interaction(interaction)` | Delivers a raw press, action or dismissal.                                                                                                                                                                      |
| `foreground(observation)`  | Delivers a raw foreground message and returns the resolution the policy chose: `permit-original`, `suppress-original` or `delegate-original`.                                                                   |
| `background(event)`        | Delivers a headless callback and returns its promise.                                                                                                                                                           |
| `rotate(state)`            | Delivers a push registration change, such as a rotated token.                                                                                                                                                   |
| `permission`               | The person's choice, so a test needs no script: `permission.set(authorization)` is what Settings now says, and `permission.answer("authorized" or "denied")` is what the person answers at the next prompt.     |
| `controls`                 | Replaceable functions that answer the SDK's calls: `ready`, `initial`, `permission`, `registration`, `display`, `acquire`. `permission` is the low-level escape hatch under `mock.permission`.                  |
| `calls`                    | Counters: `acquire`, `dispose`, `permission`, `registration`, `background`. `permission` counts the requests that reached the SDK, which prompt only while the permission is `not-determined`, and never reads. |
| `raw.sinks`                | The core's sinks, unfenced by the adapter, to deliver a stale callback after disposal and prove the core drops it.                                                                                              |

- `receive`, `press` and `act` are encoded with the real wire protocol, so the runtime decodes them as it would a production push, and a wrong `type`, wrong `data` or a wrong `input` does not compile. A push the schema refuses throws the protocol's `ChimeError` (`INVALID_PAYLOAD`) instead of being dropped. Without a schema `press` and `act` are not on the type, and a call made anyway throws `INVALID_CONFIGURATION`.
- `receive` runs the `foreground` policy like a real foreground delivery, raises `received` and returns the `ForegroundResolution`: `permit-original` when the policy presents, `suppress-original` when it suppresses and `delegate-original` when it delegates, which is also the answer without a policy. After `dispose()` it answers `suppress-original`. A data-only message is a delivery with `presentation: "application-controlled"` and no `content`. A policy that answers `{ action: "present", content }` makes one entry in `submissions`, with that content and every action its type declares. Without a non-empty title or body nothing is submitted.
- The mock's permission starts `authorized` with `canAsk` `no`, so a test needs no setup. `mock.permission.set("denied")` changes what the next read answers, as Settings would, and `set` takes `authorized`, `denied`, `not-determined` and `provisional`. `mock.permission.answer("denied")` is what the person says at the next prompt, applied when a request finds the permission `not-determined`; after that the OS shows no prompt, and `canAsk` reads `no`. A `set` is seen by the next `display` or `schedule` without a `refresh()`, see [the permission check](api.md#permission-check).
- Every delivery has an id of its own, also on the next mock, as with a real SDK. So the `idempotency.key` of a press is new after a restart, and a stored inbox takes it for the new press it is. The ids are opaque: compare them, and do not write one into a test. To deliver one press twice, pass the same `NativeInteraction` to `mock.interaction` again.
- Every delivery method throws a `ChimeError` with the code `RUNTIME_NOT_STARTED` until the Chime has acquired the mock, which `start()` does, so start the Chime first. `fire` of a notification that is not scheduled throws `NOT_CURRENT`.
- The mock reports no execution context of its own. Unless the Chime has an `execution` observable, a registered, ready consumer runs whatever the app state.
- `MockAdapter<typeof schema>` annotates a mock held in a variable or a parameter. `MockDelivery` is the argument type of `receive` and `press`, `MockAction` of `act`, and `MockEndpoint` is the push endpoint the mock registers. All are exported from `@priemskiyyy/chime/mock`. `ReturnType<typeof createMockAdapter>` does not describe the mock for your schema, because the function is generic over it: use `MockAdapter`.
- The default clock reads `Date.now()` at each call, so `vi.useFakeTimers()` moves every expiry, deadline and `checked.at` along with the timers. Pass `now` only to hold or step the clock by hand.

## Assert what was submitted

```ts
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expect, test } from "vitest";
import { z } from "zod";

const schema = { reminder: z.object({ taskId: z.string() }) };

test("a reminder is submitted once, with its text", async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });

  await chime.start();

  const result = await chime.display({
    id: "task-1",
    type: "reminder",
    data: { taskId: "1" },
    content: { title: "Water the plants" },
  });

  expect(result.status).toBe("submitted");
  expect(mock.submissions).toHaveLength(1);
  expect(mock.submissions[0]?.content).toEqual({ title: "Water the plants" });

  chime.dispose();
});
```

Build your application's Chime from a function that takes the adapter, and tests can pass the mock while production passes `expo(...)`. Your schema, your foreground policy and your consumer are then the code under test. Type what the function returns, and any helper that takes the Chime, as `Chime<typeof schema, NotificationAdapter>`:

```ts
import { Chime } from "@priemskiyyy/chime";
import type { NotificationAdapter } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expect, test } from "vitest";
import { schema } from "./schema";

export const createChime = (adapter: NotificationAdapter) =>
  new Chime({ adapter, schema });

const remind = (chime: Chime<typeof schema, NotificationAdapter>) =>
  chime.display({
    id: "task-1",
    type: "reminder",
    data: { taskId: "1" },
    content: { title: "Water the plants" },
  });

test("the code under test takes any adapter", async () => {
  const mock = createMockAdapter({ schema });
  const chime = createChime(mock.adapter);

  await chime.start();

  expect((await remind(chime)).status).toBe("submitted");
  chime.dispose();
});
```

A Chime over the mock is not assignable to `typeof chime` of your real adapter, because the adapter is part of the Chime's type, and the same holds the other way round. `Chime<typeof schema, NotificationAdapter>` accepts both. `ChimeProvider` takes any adapter over the registered schema, see [React](react.md#test-components).

## Test the denied path

A person who denies notifications, or turns them off in Settings later, is an ordinary state of the world. `mock.permission` stages it, and the same Chime sees each change:

```ts
import { Chime } from "@priemskiyyy/chime";
import type { LocalNotificationRequest } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expect, test } from "vitest";
import { z } from "zod";

const schema = { reminder: z.object({ taskId: z.string() }) };

const request = {
  id: "task-1",
  type: "reminder",
  data: { taskId: "1" },
  content: { title: "Water the plants" },
} satisfies LocalNotificationRequest<typeof schema>;

test("a denial blocks the display until the person allows it in Settings", async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });

  mock.permission.set("not-determined");
  mock.permission.answer("denied");
  await chime.start();
  await chime.permissions.request();

  expect(await chime.display(request)).toMatchObject({
    status: "failed",
    error: { code: "PERMISSION_REQUIRED", outcome: "not-started" },
  });
  expect(mock.submissions).toEqual([]);
  expect(mock.calls.permission).toBe(1);

  mock.permission.set("authorized");

  expect((await chime.display(request)).status).toBe("submitted");
  expect(mock.submissions).toHaveLength(1);
  chime.dispose();
});
```

The first `display` fails without reaching the SDK, so `mock.submissions` stays empty. After `set("authorized")`, the person switching notifications on in Settings, the next `display` is submitted. `mock.calls.permission` counts the one prompt, and reads are never counted.

## Deliver what the SDK would

A received push is `{ type, data }`. The mock encodes it, so the test cannot drift from the real wire format, and `receive` returns what the `foreground` policy decided, so a test can ask whether a push that arrives in the foreground is shown:

```ts
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expect, test } from "vitest";
import { schema } from "./schema";

test("a reminder reaches the typed event and the policy suppresses it", async () => {
  const mock = createMockAdapter({ schema });

  const chime = new Chime({
    adapter: mock.adapter,
    schema,
    foreground: () => ({ action: "suppress" }),
  });

  const received: string[] = [];

  chime.events.on("received", ({ notification }) => {
    if (notification.type === "reminder") {
      received.push(notification.data.taskId);
    }
  });
  await chime.start();

  expect(mock.receive({ type: "reminder", data: { taskId: "1" } })).toBe(
    "suppress-original",
  );
  expect(received).toEqual(["1"]);
  chime.dispose();
});
```

To deliver a message the schema would refuse, or an observation of your own, hand a raw `NativeObservation` to `receive` or `foreground`, which behave the same. A message with no envelope, an unknown type or a payload the schema refuses becomes `unrecognized` or `invalid` and never reaches a typed handler. Build a payload that follows the wire format with `encodeEnvelope`, see [the wire protocol](protocol.md#encode-on-the-sender):

```ts
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expect, test } from "vitest";
import { schema } from "./schema";

test("a message with no envelope is unrecognized", async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });
  const reasons: string[] = [];

  chime.events.on("unrecognized", ({ reason }) => {
    reasons.push(reason);
  });
  await chime.start();

  mock.receive({
    payload: undefined,
    content: { title: "Water the plants" },
    native: {},
    ref: null,
    origin: "remote",
    occurrence: { id: "occurrence-1", confidence: "native" },
    provenance: "live",
    presentation: "provider-controlled",
    expires: null,
  });

  expect(reasons).toEqual(["missing-envelope"]);
  chime.dispose();
});
```

A scheduled notification needs no hand-built observation. `fire` moves it from scheduled to displayed and raises what the OS would, so `scheduled.list()`, `displayed.list()` and `received` behave as they do on a device. The `received` event fires before the list shows the notification, so read `displayed.list()` after a tick:

```ts
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expect, test } from "vitest";
import { schema } from "./schema";

test("a scheduled reminder is displayed when it fires", async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });

  await chime.start();
  await chime.schedule({
    id: "task-1",
    type: "reminder",
    data: { taskId: "1" },
    content: { title: "Water the plants" },
    trigger: { at: Date.now() + 60_000 },
  });

  expect(mock.fire("task-1")).toBe("permit-original");

  const displayed = await chime.displayed.list();

  expect(displayed).toMatchObject({
    status: "ready",
    value: { refs: [{ id: "task-1" }] },
  });
  chime.dispose();
});
```

## Drive the consumer

A queued interaction reaches the consumer once it is ready. A button is `act`, and a press is `press`. For a text action `input` is required, and the consumer receives the validator's output:

```ts
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { expect, test } from "vitest";
import { schema } from "./schema";

const settle = async () => {
  for (let turn = 0; turn < 20; turn += 1) {
    await Promise.resolve();
  }
};

test("a reply waits for a ready consumer and arrives typed", async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });
  const replies: string[] = [];

  const consumer = chime.interactions.consume(
    (interaction) => {
      if (interaction.type === "message" && interaction.action === "reply") {
        replies.push(interaction.input);
      }
    },
    { ready: false, scope: null },
  );

  await chime.start();
  mock.act({
    type: "message",
    data: { conversationId: "7" },
    action: "reply",
    input: "On my way",
  });
  await settle();

  expect(replies).toEqual([]);
  expect(chime.interactions.get()).toHaveLength(1);

  consumer.update({ ready: true, scope: "session-1" });
  await settle();

  expect(replies).toEqual(["On my way"]);
  expect(chime.interactions.get()).toEqual([]);
  chime.dispose();
});
```

The test never sleeps: it releases the consumer with `update` and yields to the microtask queue. To test that a press waits while the app is behind another app, give the Chime an `execution` observable (any object with `get()` and `subscribe(listener)` over `{ phase, interaction }`) that reads `phase: "background"`, then flip it to `foreground`. For a handler that never settles, use fake timers and `interactions.timeout`, then assert the interaction is `uncertain` and that `retry(id)` without `uncertain: true` is refused.

## Script a slow or failing SDK

`mock.controls` holds the functions that answer the SDK's calls. Replace one before you start to script a failure; the defaults are well behaved.

A call that throws or rejects is a failure, `NATIVE_REJECTION`, and the next command for the same id runs. A call that is still running when its deadline passes is `unknown`, and the id stays closed until the SDK answers late:

```ts
import { Chime } from "@priemskiyyy/chime";
import type {
  LocalNotificationRequest,
  NativeResult,
  NotificationRef,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

const schema = { reminder: z.object({ taskId: z.string() }) };

const request = {
  id: "task-1",
  type: "reminder",
  data: { taskId: "1" },
  content: { title: "Water the plants" },
} satisfies LocalNotificationRequest<typeof schema>;

afterEach(() => vi.useRealTimers());

test("a rejecting SDK is a failure and does not lock the id", async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });

  await chime.start();
  mock.controls.display = () => Promise.reject(new Error("native failure"));

  expect(await chime.display(request)).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", outcome: "unknown" },
  });

  mock.controls.display = (native) =>
    Promise.resolve({ status: "accepted", value: native.ref });

  expect((await chime.display(request)).status).toBe("submitted");
  chime.dispose();
});

test("a timed out display blocks the same id until the SDK answers late", async () => {
  vi.useFakeTimers();

  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });
  let answer: (result: NativeResult<NotificationRef>) => void = () => {};

  mock.controls.display = () =>
    new Promise((resolve) => {
      answer = resolve;
    });
  await chime.start();

  const pending = chime.display(request, { timeout: 10 });

  await vi.advanceTimersByTimeAsync(10);

  expect((await pending).status).toBe("unknown");
  expect(await chime.display(request)).toMatchObject({
    status: "failed",
    error: { code: "OUTCOME_UNKNOWN" },
  });

  const ref = mock.submissions[0]?.ref;

  if (ref === undefined) {
    throw new Error("The display never reached the SDK.");
  }

  answer({ status: "accepted", value: ref });
  await vi.advanceTimersByTimeAsync(0);
  mock.controls.display = (native) =>
    Promise.resolve({ status: "accepted", value: native.ref });

  expect((await chime.display(request)).status).toBe("submitted");
  chime.dispose();
});
```

The same hooks script the rest. `controls.permission` is the low-level escape hatch under `mock.permission`: it answers every read, including the one before each `display`, and every request, with any `PermissionState` (denied, provisional, not determined, each with a `canAsk` of `yes`, `no` or `unknown`). A `denied` one makes `display` and `schedule` fail with `PERMISSION_REQUIRED` and leaves `mock.submissions` empty, see [the permission check](api.md#permission-check). `controls.registration` answers with any endpoints, `controls.ready` holds the start by returning a promise you resolve later, `controls.initial` supplies the press that launched the app, and `controls.acquire` runs while the adapter acquires, which is how to deliver a callback re-entrantly. `mock.rotate(state)` rotates a token.

## Dispose between tests, and React

A Chime that is not disposed keeps its claims on the mock and its timers. Call `chime.dispose()` at the end of each test, or in `afterEach`, and create a new `createMockAdapter()` per test so one test's ownership claim cannot conflict with the next. A component test renders under a `ChimeProvider` over a mock-backed Chime and disposes the Chime after unmounting, see [React](react.md#test-components).

## Jest

The packages are ESM only. Jest does not transform `node_modules` by default, so the first import of a Chime package fails with `Must use import to load ES Module`. Tell its Babel transform to compile `@priemskiyyy/*`. With a hoisted `node_modules` (npm, Yarn, or pnpm with `node-linker=hoisted`):

```js
module.exports = {
  transformIgnorePatterns: ["/node_modules/(?!(@priemskiyyy)/)"],
};
```

pnpm's default layout stores a package under `node_modules/.pnpm/<name>@<version>/node_modules/<name>`, and Jest matches that real path. It contains `.pnpm`, so the pattern above still ignores the files. Use a pair: the first lets `.pnpm` and `@priemskiyyy` through, and the second ignores everything inside `.pnpm` except the Chime packages.

```js
module.exports = {
  transformIgnorePatterns: [
    "/node_modules/(?!(\\.pnpm|@priemskiyyy))",
    "/node_modules/\\.pnpm/(?!(@priemskiyyy))",
  ],
};
```

A preset such as `jest-expo` or React Native's sets its own `transformIgnorePatterns`, and yours replaces it. Keep its package list and add `@priemskiyyy/.*` to the alternatives, so `node_modules/(?!(...|@priemskiyyy/.*))` where `...` is what the preset already lists. Under pnpm's layout the same `.pnpm` problem applies.

Outside Jest, a CommonJS file can `require()` these packages on Node 22.12 and newer. Older Node throws `ERR_REQUIRE_ESM`.

This was tried once by hand with Jest 30 and `babel-jest` against the packed tarballs of these packages: the default failed with the error above, the first pattern passed in a hoisted install and failed under pnpm's layout, and the pair passed under pnpm's layout. No gate runs Jest. `jest-expo` and React Native's preset themselves were not tried, so the preset advice above is the same regular expression, not a tested setup.

## Testing an adapter you wrote

`testNotificationAdapter(name, create)` registers the conformance suite for one configuration of an adapter. It checks that construction is cold, that every declared operation has a port and every port is declared, and that cleanup stops retained SDK callbacks from reaching the core. It cannot check mapping or evidence, so add tests of your own. See [writing an adapter](writing-an-adapter.md#test-it).
