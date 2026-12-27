# World fuzz

A fuzz whose oracle is the world, not Chime's own model. A fake world owns the ground truth (permission, push token, badge, visibility, clock, whether each SDK call is answered, held or rejected, what the person answers at a prompt) and changes it between steps. A random script of app actions interleaves with those changes. Every expectation is derived from the world's own log at the moment of the call, so a decision Chime makes from a cached view of something the OS can change is caught even when Chime's own tests pin the rule.

It exists because the permission gate once trusted a cached `authorized` snapshot: every test, review and fuzzer judged Chime against Chime's model, and every fake SDK held still between calls.

## Run

From the repo root, after `pnpm build`:

```sh
# the default gate, part of pnpm test:unit and pnpm test:coverage (about 9 s)
pnpm exec vitest run --project core packages/core/src/world/world.fuzz.test.ts

# the heavy run: 100000 scripts per timer mode, minutes
pnpm test:world

# every order of three steps, and every act inside of every callback, minutes
pnpm test:orders

# long stories of only what meets in one moment. Tear needs Bun
pnpm test:tear

# all of it and the planted mistakes, which is what the nightly workflow runs
pnpm attack

# one seed, one timer mode, more scripts
WORLD_RUNS=20000 WORLD_SEED=7 WORLD_TIMERS=fake pnpm exec vitest run --project core packages/core/src/world/world.fuzz.test.ts

# list every failure class with a 1-minimal replay each (not a gate, not in the default run)
WORLD_SURVEY=1 WORLD_RUNS=20000 pnpm exec vitest run --project core packages/core/src/world/world.survey.test.ts
```

Variables: `WORLD_RUNS` scripts per timer mode (default 2000), `WORLD_SEED` (default 20260210), `WORLD_TIMERS=fake|real` (default both), `WORLD_STRICT=1` (also fail on the documented limits and known bugs), `WORLD_IGNORE=kind,kind` (skip more classes), `WORLD_STATS=1` (print what the run exercised, and how often each ignored class appeared), `WORLD_DEPTH` (how many steps an order has, default 2), `WORLD_INSIDE` (how many steps come before the act inside of a callback, default 0), `RACE_RUNS` and `RACE_SEED` for Tear, and for the survey `WORLD_COUNTS=1` (count only) and `WORLD_ONLY=class` (minimize one class).

A failure prints the seed, the timer mode, a 1-minimal replay (fast-check shrinks, then `minimizeScript` removes steps and `continue` markers until none can go) and the replay as JSON. Paste the JSON into a test: `replay(script, timers)` from `replay.fixture.ts`.

## Layout

Outside `types/`, everything but the tests is a `*.fixture.ts` with one exported unit, which coverage skips by name.

- `world.fuzz.test.ts` is the gate. `world.rules.test.ts`, `world.writes.test.ts`, `world.queuedWrites.test.ts` and `world.findings.test.ts` are deterministic replays, one per rule and per fixed bug. `world.survey.test.ts` is the survey, skipped unless `WORLD_SURVEY=1`.
- `world.orders.test.ts` plays every short order of `script/shortSteps.fixture.ts` after each of `script/beginnings.fixture.ts`, settled and in one tick. `world.inside.test.ts` plays each act of an application inside of each callback. `races.tear.ts` plays long stories of a launch press, a sign-out, a start and a token under Tear, which shortens what fails.
- `fake/`: the world. `createWorld` assembles it over `createMockAdapter`: the truth, the log of changes and of every SDK call (`createWorldLog`), whether each kind of call is answered, held or rejected (`createCallModes`), the execution view, and the `wrap*Ports` that make every SDK call sample the truth at its own moment. A held read samples when invoked, a held write or prompt when released. Each `SdkCall` carries three ticks: `invoked`, `sampled` (the world read its truth) and `delivered` (the answer reached Chime). `commandOwner` carries the script step into the badge call it causes; a display or schedule carries its step in the envelope instead.
- `script/`: the grammar. `types/WorldStep.ts` lists the steps, the `*Steps.fixture.ts` files weigh them, `scenarioPrefixes` opens a script where a rare rule applies (a handler running, a permission read held, a badge write past its timeout), and `then: "continue"` skips the settle so the next step overlaps the previous command. `minimizeScript` and `formatScript` shrink and print a failing script.
- `runner/`: `runScript` plays a script against the world and returns a `Trace` (world log, commands with the truth at issue, observations, permission publishes, deliveries, handler calls, leaks). It decides nothing. `runner/finale/` calms the world, makes the app able and issues the closing commands. `runner/outcomes/` turns each result into an `Outcome`.
- `fake/createLaunch`: the press that opens the app. The SDK keeps it until it is asked and gives it out once, and a press that meets an app which was open before comes live.
- `runner/reactInside`: every callback of the application ends there. `inside` in the options of `runScript` names one by its number, and the `inside` step takes the next one.
- `steps/`: `applyStep` routes a step to `apply<Group>Step`, one per group of step kinds.
- `trace/`: questions the oracles ask of a `Trace`.
- `oracles/`: `checkTrace` runs every `check*` listed in it. The subfolders group them as below. `knownLimits.fixture.ts` and `knownBugs.fixture.ts` list what the default run ignores.

## Oracles

Each violation names its class (`gate.stale-join`, `badge.snapshot`); the survey lists them.

- Gate (`gate/`: `checkPermissionGate`, `checkGateCalls`, `checkGateRefusals`, `checkGateBound`): a display, schedule or presentation reaches the SDK iff the world's permission answer, taken after the command was made, was not denied. A refusal needs a denied answer from the world and is never made while a prompt is open. A read the world holds for the gate's 3 s bound is no denial: the command is submitted.
- Results (`results/`: `checkStartOutcomes`, `checkCommandOutcomes`, `checkStartJoin`): every status and error code is explained by the world: not started, disposed, timeout, rejection, invalid trigger. `checkCommandOutcomes` hands a success to `checkSuccessOutcome` and a failure to `checkFailureOutcome`. A command is judged by its own SDK call: a queued badge write is not credited with the answer of the write ahead of it. A command made while `start` is in flight sees no SDK call before the world answered ready, and fails with the start's code when the start failed.
- Freshness (`results/checkRefreshFreshness`): a refresh or register that resolves `ready` hands back what the world held when it was made.
- Snapshots (`snapshots/`: `checkPermissionSnapshot`, `checkPushSnapshot`, `checkBadgeSnapshot`, `checkBadgeStatus`, `checkPermissionPublishes`): with no call outstanding, `permissions.get()`, `push.get()` and `badge.get()` equal the world's last answers in the order the world sampled them. The badge `status`, `error` and `checked` follow the last read that ran alone. A subscriber is never told twice about one ready permission snapshot.
- Foreground (`snapshots/checkForegroundReread`): when the world returns the app to `active` from `inactive` or `background`, the runtime reads the permission before the app does anything else.
- Interactions (`interactions/`): handled once, one at a time, not after a day and not through a listener that is over, never twice, never lost, never while the consumer is not ready or the world says headless, inactive or background, never after dispose. A running attempt is abandoned for headless, background, a consumer change, the clock past its timeout or dispose; the app turning inactive and back never abandons it, and a finished attempt leaves no record.
- Launch press (`interactions/checkInteractionDelivery`, `checkLaunchReads`): the press that opened the app is asked for, handled once, and asked for no more than once in each start, or twice when a start had found nobody in front.
- People (`interactions/checkSignOut`): what the queue shows when somebody signs out, and the application drops, is never handled afterwards. Chime knows no people, so this is a law about what an application can do, and not a promise that a new scope keeps a waiting press from the next one.
- One owner (`lifecycle/checkOneOwner`): a second Chime over an SDK that is held answers `OWNERSHIP_CONFLICT`, and the first goes on.
- Cancelled commands (`results/checkAborts`): one that its caller cancelled before the SDK had it never reaches the SDK.
- Badge writes (`badgeWrites/`): a write the world held past its timeout keeps later writes `unknown` until a read begun after the timeout and answered by the world settles it, and not before. The timeout is the command's, counted from when it was made, so time spent queued counts (`isGivenUp`).
- Lifecycle (`lifecycle/`): no SDK call, timer, execution listener or unhandled rejection after dispose, every command resolves, and after the world calms Chime converges on it.

## Documented limits and known bugs

The default run ignores these classes by name, each with its line in `oracles/knownLimits.fixture.ts`. All but one are promises the documentation makes, not defects: a read already in flight is joined (so its answer may predate the command), an open prompt is undecided, a call that `dispose` interrupts or that fails behind a newer call resolves the snapshot as it stands, and a refresh resolves the count `get()` then holds (which can carry the error of an older read). The other one is an open question: a subscriber that ends an attempt as it begins parks the press as `uncertain`, although no handler ran, and `Chime.queue.test.ts` pins that. The badge oracle also stands down for a write the world applies only after a read begun after the write's command timed out has settled it, because Chime stopped listening to that write; the SDK call of a write that waited in the queue may then be younger than the timeout.

`oracles/knownBugs.fixture.ts` is empty. A real fault the world finds and that is not fixed yet goes there with a `test.fails` replay in `world.findings.test.ts`, and both are deleted once it is fixed.

## Add a step kind

Add the kind to `types/WorldStep.ts`, a weighted entry to the matching `script/*Steps.fixture.ts`, a branch to the `steps/apply*Step.fixture.ts` of its group, and the kind to that group's route in `steps/applyStep.fixture.ts`. TypeScript names whichever of these is missing.

## Add an oracle

Add a field the oracle needs to `types/Trace.ts` (or a new `SdkCall` field), record it in `fake/` or `runner/`, write `oracles/<group>/checkX.fixture.ts` returning `Violation[]`, and add it to `checkTrace`. Then watch it fail: break the code under test on purpose and confirm the class appears in the survey. `scripts/mutate.mjs` holds two such breaks the world must catch: the stale permission cache (`world.fuzz.test.ts`) and a denial newer than the command (`world.findings.test.ts`).

## What it does not prove

The clock only goes forward here. That it can be set back is a fixed test of `Lane`.

It is a fake world over a fake SDK. It says nothing about device behavior. Oracles are only as sharp as the world's log: a call the world cannot see (a native cache) is invisible, and two answers delivered in the same synchronous burst are accepted in either order. It reached its classes within the script grammar and the runs it was given; no run proves their absence.
