# Agent guide

Chime is a typed, provider-independent runtime for push and local
notifications, with one adapter for each SDK. It follows the conventions of the
author's other libraries, and nothing here depends on them. Before changing
code, read `CONTRIBUTING.md` for layout, style and the adapter rules,
`docs/internals/architecture.md` for the owners and the invariants,
`docs/interactions.md` for the queue, and the tests beside the file you touch.
Where this file and `CONTRIBUTING.md` differ, `CONTRIBUTING.md` wins.

- The model: one `Chime` per application over one `adapter`, or two joined by
  `combine`. The core owns validation, the claim on each native resource, the
  order of commands, permission and registration snapshots, the badge, the
  interaction queue and diagnostics. An adapter translates one SDK and nothing
  more. The core never branches on an adapter id.
- A press is what a person did, so it is never lost in silence. It waits in the
  queue while nobody can act on it, goes to one consumer at a time, and is
  parked as `uncertain`, never replayed, when an attempt may have had an effect.
- Evidence is never upgraded. An accepted call is not a visible notification, a
  failed read is not a denial, and a cancellation is not a rollback. What
  nobody knows reads `unknown`.
- A decision reads the operating system at that moment, and never Chime's own
  snapshot. A person changes the permission without telling anybody.
- Chime knows no people, only the scope that a consumer names. Leaving one drops
  its presses, and one from before anybody was named stays. It is a fence and no
  authentication, and an application authorizes the target before it opens one.
- Provider SDKs are injected and typed structurally, so a package imports none
  at runtime. A fake is modelled on a named version of its SDK: read that
  source in `node_modules`, the native part too, before you change either.
- An SDK's own words never reach a `ChimeError`, an event or a diagnostic.
  Only `onNativeError` gets them.
- A public name, type or answer changes only when the owner says so, also to
  fix a bug. Write the question down, with what you recommend.
- `packages/core/src/world` is the model of the outside: a fake world owns the
  truth, and every expectation comes from its log. Extend it, and do not write
  a second one beside it.
- A new test is watched failing before it is trusted. When the implementation
  came first, break it on purpose and confirm the test goes red. A mistake
  worth remembering goes into `scripts/mutants.mjs`.
- `docs/verification.md` says what never ran. Move a line from there only when
  it really ran, and never call a fake, an emulator or a simulator a device.
- Style: ESLint enforces what it can, and no inline comment can switch a rule
  off. The ones that are easy to miss: no `as`, no `readonly`, no `switch`, no
  logical assignment, no ternary as an answer, one exported arrow function per
  file, handlers named `handle*`, `src/...` imports, and comments only for what
  the code cannot say.
- Use plain punctuation and no em dashes in code, comments, prose and commit
  messages.
- Verify with `pnpm check` and read its output. Do not commit, push or publish
  unless asked, and never add an attribution trailer or footer anywhere.
