---
description: "Write a Chime adapter for another notification SDK: createNotificationAdapter, the descriptor, resource ownership, the context and ports, observations, combine, conformance, contract checks and the evidence rules."
---

# Writing an adapter

An adapter translates one notification SDK into Chime's contract. It installs the SDK's listeners, answers the operations it implements, and reports what the SDK observed. The core owns everything else: validation, ownership, lifetimes, ordering, presentation decisions, interaction consumption and diagnostics. The core never branches on an adapter's id.

Start from an application requirement the shipped adapters cannot meet, and read the SDK's current documentation, its declarations and its native callback ownership before choosing what to implement. Two adapters that each pass conformance do not prove two native SDKs can share an application.

## The smallest adapter

```ts
import { createNotificationAdapter } from "@priemskiyyy/chime";

type PagerMessage = { payload?: string; title?: string };

type Pager = {
  onMessage: (listener: (message: PagerMessage) => void) => () => void;
  hasPermission: () => Promise<boolean>;
  show: (notification: {
    id: string;
    title: string;
    data: { chime: string };
  }) => Promise<void>;
};

export const pager = ({ sdk }: { sdk: Pager }) =>
  createNotificationAdapter<Pager, never, PagerMessage>({
    native: sdk,
    descriptor: {
      id: "pager",
      operations: ["permission.read", "display"],
      resources: [{ key: sdk, name: "chime.notifications" }],
      actions: { foreground: false, background: false, text: false },
    },
    acquire: (context) => {
      const stop = sdk.onMessage((message) => {
        context.sink.foreground({
          payload: message.payload,
          content: message.title === undefined ? {} : { title: message.title },
          native: message,
          ref: null,
          origin: "remote",
          occurrence: null,
          provenance: "live",
          presentation: "provider-controlled",
          expires: null,
        });
      });

      context.cleanup(stop);

      return {
        ready: Promise.resolve(),
        ports: {
          permissions: {
            read: async () => ({
              authorization: (await sdk.hasPermission())
                ? "authorized"
                : "denied",
              canAsk: "unknown",
              settings: {
                alert: "unknown",
                sound: "unknown",
                badge: "unknown",
              },
            }),
          },
          display: async (request) => {
            await sdk.show({
              id: String(request.ref.native.id),
              title: request.content.title ?? "",
              data: { chime: request.envelope },
            });

            return { status: "accepted", value: request.ref };
          },
        },
      };
    },
  });
```

`createNotificationAdapter` is the only adapter factory. It takes the SDK as `native`, a `descriptor` and an `acquire` function, and returns a cold adapter: nothing above runs until a `Chime` starts. It freezes the descriptor, and it guards the sink, so a callback the SDK delivers after the Chime is disposed is dropped before it reaches the core. The type parameters are the SDK's own type, the push endpoint type (`never` for an adapter with no push) and the type of the SDK's event objects, which become the `native` of a `received` event.

The pager behaves the same on both platforms. When your SDK does not, take `platform: PlatformOS`, the type of React Native's `Platform.OS`, and narrow it with `readPlatform(platform, "pager")`. It answers `"ios"` or `"android"` and throws `INVALID_CONFIGURATION` for any other platform, naming the adapter, so one call builds the adapter for both platforms and the web fails at once, see [the web](getting-started.md#on-the-web). Declare in the descriptor only the operations and actions the platform in hand implements.

## The descriptor

Cold facts about the implementation. They are read at construction, before any SDK call.

| Field        | Meaning                                                                                                                                                                                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | The adapter's name. It is the `owner` of every reference the Chime mints, so changing it orphans references. `combine` joins two with `+`.                                                                                                                                                   |
| `operations` | The operations implemented on this platform, from `permission.read`, `permission.request`, `settings.open`, `push.register`, `push.refresh`, `display`, `schedule`, `displayed.list`, `displayed.dismiss`, `scheduled.list`, `scheduled.cancel`, `badge.read`, `badge.set` and `background`. |
| `resources`  | `{ key, name }` claims on borrowed SDK objects. See [ownership](#ownership).                                                                                                                                                                                                                 |
| `actions`    | Which action kinds the adapter can carry: `foreground`, `background` and `text`. A schema action outside it makes `new Chime` throw `INVALID_CONFIGURATION`, with a message that names the adapter, the notification type, the action and the fix.                                           |

Declare an operation only if you implement it on that platform, and omit the port otherwise. The core never calls a stub that pretends to succeed: Firebase on Android omits `permission.request` because the SDK's version is a no-op, and `permissions.request()` answers `UNSUPPORTED_OPERATION`. Do not supply methods whose only job is to throw.

## Ownership

Two Chimes must not both own one native resource: two listeners on the same SDK, two handlers in a global slot, two task definitions under one name. The descriptor's `resources` make that explicit. Each is a stable borrowed object as `key`, such as the SDK module or the `Messaging` instance, and a `name`. `start()` and `registerBackgroundHandler()` reserve every claim before `acquire` runs, and a second Chime that wants the same pair fails with `OWNERSHIP_CONFLICT` until the first is disposed. The registry is a versioned global, so duplicate copies of the package and fast refresh still collide.

Claim what you install: the SDK module for its listeners, the task manager and task name for a task, a provider's subscription object for its change listener. A background handler slot the SDK keeps globally, such as Notifee's `onBackgroundEvent`, cannot be released: say so in the README, and fence the retained handler so it drops events after disposal.

## The context

`acquire(context)` runs when the Chime starts, or when it registers a background handler. It returns synchronously a connection, and its asynchronous setup goes in `ready`.

| Field         | Meaning                                                                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `namespace`   | The Chime's namespace, to decode references with `decodeNotificationRef`.                                                                                                                                             |
| `owner`       | Your descriptor `id`, or the joined id inside `combine`. References are minted and decoded under it.                                                                                                                  |
| `sink`        | How you report what the SDK observed. See [observations](#observations).                                                                                                                                              |
| `now`         | The Chime's clock. An adapter never reads the wall clock.                                                                                                                                                             |
| `definitions` | The prepared native metadata for the schema: each type's actions and, when it has actions, its iOS category `${namespace}.${type}`. A frozen lookup with `get` and `values`; register categories and buttons from it. |
| `cleanup`     | Registers a function to undo what you just installed. Cleanups run in reverse order on disposal, and one that throws is contained.                                                                                    |
| `active`      | `false` once the Chime was disposed or the start failed.                                                                                                                                                              |

Chime stamps the application's `{ phase, interaction }` on what you report, and `combine` decides which half of a pair reports presses, so an adapter installs its listeners the same way alone or in a pair.

Register each listener's cleanup in the line after you install it, keep the SDK's exact subscription for removal, and check `context.active()` after every `await` and after anything that can call back into the application. The core also drops a stale callback at its own sink, but the SDK should not be left holding your listeners.

## The connection and the ports

```ts
import type { NativePorts } from "@priemskiyyy/chime";

type Connection = {
  ports: NativePorts;
  ready: Promise<void>;
  background?: () => Promise<void>;
};
```

`ready` settles when setup is done, such as creating a channel or registering categories; a rejection fails the start, keeping a `ChimeError` you reject with and turning anything else into `NATIVE_REJECTION`. `background` installs the SDK's headless callback and is required exactly when `operations` includes `background`. The core calls it from `registerBackgroundHandler()`.

| Port                                      | Answers                                                                                                                                  |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `permissions.read`, `request`, `settings` | A `PermissionState`: `authorization`, `canAsk` (`yes`, `no` or `unknown`) and per-setting states. `request` takes the effective options. |
| `push.register`, `push.refresh`           | A `RegistrationState`: `endpoints`, `freshness` and `subscription`.                                                                      |
| `display`, `schedule`                     | A `NativeResult<NotificationRef>`. `schedule` also receives `{ at }`, epoch milliseconds.                                                |
| `displayed.list`, `scheduled.list`        | `{ refs, completeness }`. Return only references this runtime owns.                                                                      |
| `displayed.dismiss`, `scheduled.cancel`   | A `NativeResult<undefined>` for one reference.                                                                                           |
| `badge.read`, `badge.set`                 | A number, and a `NativeResult<undefined>`.                                                                                               |
| `initial`                                 | The press that launched the application, or `null`. Read once, after start.                                                              |

The core calls `permissions.read` before every `display`, `schedule` and presentation and fails the command with `PERMISSION_REQUIRED` while the answer is `denied`, see [the permission check](api.md#permission-check). So report `denied` only for a known denial and `not-determined` or `unknown` otherwise, keep the read cheap, because each command costs one, and let it fail rather than guess. An adapter that declares no `permission.read` is never gated, and the display and schedule ports need no permission check of their own.

A command port answers `accepted` or `rejected`, and lets the core handle time:

- `{ status: "accepted", value }`: the SDK took the call. It is not visible delivery.
- `{ status: "rejected", error }`: the call failed, for example you refused an option before calling the SDK, or the SDK refused it. The caller gets `failed`.
- A thrown error or a rejected promise is the same failure. The core turns it into `rejected` with `NATIVE_REJECTION` (a `ChimeError` keeps its own code), whose `outcome` stays `unknown`, and the id is not locked. Let it throw, or return `rejected` with a `ChimeError` that has a `code` and an `operation` (`new ChimeError({ code, operation })`, typed `ChimeErrorOptions`, where only `INVALID_CONFIGURATION` takes a `message`); a provider's error text must not become a code or a message. Letting the SDK's rejection propagate out of the port also hands the raw error to the application's opt-in `onNativeError`, which an adapter that catches the rejection itself cannot do, so catch only what you must, and say so in the README.

There is no third answer: a port never says `unknown`, and the type refuses it. Only the core does, because only the core knows a caller stopped waiting. When a caller's deadline passes, or its signal aborts, while your promise is pending, the caller gets `unknown`, and if your promise settles later, `accepted` or `rejected`, the doubt is cleared. A slow SDK call should stay pending, not be turned into anything else.

Display requests arrive validated and copied. `request.envelope` is the string the notification must carry in its data under `chime`, so a press on it decodes later; `request.ref` is the reference to return, minted with `namespace` and `owner`; `request.actions` are the prepared buttons, every action the type declares; `request.android` and `request.ios` carry channel, group and thread. The iOS category is `context.definitions.get(request.type)?.ios.category`. Map what you can or refuse it with `UNSUPPORTED_OPERATION`, and document each refusal.

## Observations

Everything the SDK observes goes through the sink as a `NativeObservation`, which says as much as you can prove and no more.

| Field          | Meaning                                                                                                                                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `payload`      | The envelope string from the provider's data under `chime`, or `undefined` when there is none. Read it once; the core parses and validates it. Do not wrap or reshape it.                                                                       |
| `content`      | The text the SDK shows: `title`, `body`, `subtitle`. Chime never presents a message with neither a title nor a body, even when it is `application-controlled`; the application's foreground decision and `context.present` may add the text.    |
| `native`       | The SDK's own event object, typed by the third type parameter.                                                                                                                                                                                  |
| `ref`          | The owned reference when the id decodes with `decodeNotificationRef`, otherwise `null`. A remote message owns none.                                                                                                                             |
| `origin`       | `local` for a notification the application scheduled or displayed, `remote` or `unknown`. A `local` observation with a decoded `ref` is the application's own, also from an earlier process, and the foreground policy is never asked about it. |
| `occurrence`   | `{ id, confidence }` with `native`, `correlated` or `heuristic`, or `null`. A native id that is not unique per occurrence is not `native`: say what you know.                                                                                   |
| `provenance`   | `live`, or `initial` for the press that launched the application.                                                                                                                                                                               |
| `presentation` | Who shows it: `provider-controlled` (the SDK, and Chime can influence it), `application-controlled` (nothing has, and Chime may), `provider-managed-uncontrolled` (the OS or provider, and Chime cannot) or `unknown`.                          |
| `expires`      | When the SDK says it stops mattering, or `null`.                                                                                                                                                                                                |

The core stamps the execution context, so an observation has no field for it, and what arrives through `background` is told with `delivery: "background"`. An interaction is the same observation plus `kind` (`press`, `dismiss` or `action`), the `action` name and the reply `input`. The names are untrusted until the core checks them against the schema.

| Sink method           | Use                                                                                                                                                                                                                                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `foreground(event)`   | A message arrived in the application process, and the SDK may wait for a synchronous answer. Returns `permit-original`, `suppress-original` or `delegate-original`; apply it to the original notification, and do not replay a native alert to imitate control. An adapter that cannot act on the answer ignores it. |
| `interaction(event)`  | A press, action or dismissal in a visible application, including the initial press.                                                                                                                                                                                                                                  |
| `background(event)`   | A headless callback. Returns a promise the SDK may await, so return it.                                                                                                                                                                                                                                              |
| `registration(state)` | A token rotated or the subscription changed.                                                                                                                                                                                                                                                                         |
| `error(error)`        | Something failed outside a call, such as a callback that threw.                                                                                                                                                                                                                                                      |

Core owns the rest: envelope parsing, action validation, ordering, dispatch to the consumer and uncertainty. A native notification id is not automatically a unique interaction occurrence, so do not claim `native` confidence on it.

## Pairing with `combine`

`combine({ transport, presenter })` joins two adapters, and [Firebase with Notifee](adapters.md#firebase-with-notifee) has the rules and what each half owns. Write a transport so it works in the pair: own registration and permission reading, not display, and install its press listener the same way alone or in a pair, because `combine` drops every press, action and dismissal the transport reports. A tap that only the transport knows, on a notification the system showed itself, is lost in the pair, so say in its README what to send instead. Write a presenter so it owns display, scheduling, lists, the badge, presses and actions, and reads and requests permission when its SDK can. The combined descriptor takes the presenter's actions, assigns each operation to its owner and joins the resources, so both adapters' claims are reserved together. Review delegate and global-handler collisions between two SDKs before you recommend a pair: collisions are not something a fake can show.

## Test it

Every adapter runs the conformance suite, once per configuration, in `src/conformance.test.ts`:

<!-- snippet: fragment -->

```ts
import { testNotificationAdapter } from "@priemskiyyy/chime/testing";

testNotificationAdapter("pager", () => {
  const listeners = new Set<(message: { payload?: string }) => void>();

  const sdk = {
    onMessage: (listener: (message: { payload?: string }) => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    hasPermission: async () => true,
    show: async () => {},
  };

  return {
    adapter: pager({ sdk }),
    listeners: () => listeners.size,
    emit: () => {
      for (const listener of [...listeners]) {
        listener({});
      }
    },
  };
});
```

The fixture returns the adapter, `emit` to make the fake SDK deliver one callback, and `listeners` to count live subscriptions. The suite checks construction is cold (no listener before `acquire`), that every declared operation has a port and every port is declared, that `emit` reaches the sink, and that after cleanup a retained callback reaches nothing and no listener is left. It imports `vitest`, which is an optional peer of the core.

It cannot check mapping, coldness of every SDK call, or evidence. Add tests beside the code for the mapping of each operation and each race that matters: token rotation during a read, disposal during native work, the initial press against the live one, an original-event continuation, a reply, owned lists and the separate cancellation domains.

Keep the SDK's inconvenient behavior in the fake. A fake modeled on a named SDK version, in `src/fake<Name>.fixture.ts`, that does not implement the behavior under test makes that test vacuous.

### Contract checks

`src/<name>.contracts.ts` is typecheck-only and never imported. It assigns the real SDK to the structural `<Name>Like` type, proves `native` and the event type keep the real types, and refuses what must not compile:

<!-- snippet: fragment -->

```ts
import type notifeeSdk from "@notifee/react-native";

import { notifee } from "src/notifee";

export const verifySdk = (sdk: typeof notifeeSdk) =>
  notifee({
    sdk,
    platform: "android",
    android: { channel: { id: "messages", name: "Messages" } },
  });

// @ts-expect-error -- an object that is not the Notifee module is refused.
notifee({ sdk: { displayNotification: async () => "id" }, platform: "ios" });

export const unknownPlatform = (sdk: typeof notifeeSdk) =>
  // @ts-expect-error -- the platform is a React Native Platform.OS value.
  notifee({ sdk, platform: "linux" });
```

A negative check counts only when the whole file compiles to exit 0: a `@ts-expect-error` that suppresses nothing is itself an error. An SDK upgrade that changes a member you call then fails the build instead of a user's device. Type the SDK as `Pick<typeof Sdk, ...>` of exactly what you call, use property syntax for members and import the SDK only as a type.

## Package layout

```text
packages/adapters/<name>/
  LICENSE  README.md  package.json  tsconfig.json  tsdown.config.ts
  src/index.ts                  the factory and the public types, nothing else
  src/<name>.ts                 the factory
  src/<name>.contracts.ts       typecheck only, against the real SDK
  src/conformance.test.ts       testNotificationAdapter, once per configuration
  src/index.test.ts             expect(Object.keys(api)).toEqual([...])
  src/fake<Name>.fixture.ts     an in-process fake modeled on a named SDK version
  src/types/                    <Name>AdapterOptions, <Name>Like, the endpoint type
  src/utils/                    one arrow function per file, with its test beside it
  src/utils/constants/          provider names, codes and fixed options
```

- The option is `sdk`, with an options type named `<Name>AdapterOptions` and a factory named after the SDK, and `platform: PlatformOS` when the SDK differs by platform. Group related options (`android: { channel: { id, name } }`), accept them on every platform and use them only on theirs.
- The adapter imports the SDK only as a type, never initializes or closes it, and never calls its login, opt-in or purchase APIs. ESLint rejects a runtime import of `expo`, `react-native`, `@react-native-firebase` or `@notifee` in an adapter.
- `package.json` has no `dependencies`: the core is a peer at `>=0.2.0 <0.3` and a `workspace:*` dev dependency, and each SDK is an optional peer. Pin the SDK to an exact version as a root dev dependency. It sets `sideEffects: false`, ships `dist`, `README.md` and `LICENSE`, and has keywords for the SDK, then `typescript`, `chime` and `adapter`.
- Mark the adapter experimental until an exact device, OS, SDK and profile have recorded evidence.

## README requirements

An adapter README states what it maps and what its tests ran against, in this order: the title, one paragraph, Installation, Create a Chime, Options (a table), What it maps (a table of operations and SDK calls), Behavior and caveats (platforms, initialization, ownership, global slots, deprecations), Tests, License. The Tests section lists what ran and what did not. The License section links the repository's `LICENSE` by its GitHub address, and every link in the README is absolute, because npm renders it away from the repository and `pnpm verify:docs` rejects a relative one.

## Evidence rules

- **Never upgrade evidence.** An SDK call that returned is not a visible notification, a cancellation is not a rollback, and a fake SDK test is not a device test. The README says which of the three it has.
- **Reading is not running.** Where a mapping follows an SDK's source or declaration rather than a run, say so.
- **Heuristic is heuristic.** If two presses can share an occurrence id, the confidence is `heuristic`.
- **Disposal releases, it does not undo.** Say what survives it: the registered device, the channel, a task, a retained global handler.
- **An SDK upgrade reopens the mapping.** Update the types, the fake, the README and the [verification matrix](verification.md) together.
