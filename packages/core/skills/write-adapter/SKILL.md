---
name: write-adapter
description: "Use when connecting a notification SDK that has no shipped adapter to @priemskiyyy/chime: a push provider, a local presenter or a native module. Covers the descriptor, claiming the SDK, listeners and their removal, ports that do not hide a failure, the tap that launched the app, token changes, occurrence ids, one half of a combine pair, and the conformance suite. Not for using the Expo, Firebase, Notifee or OneSignal adapters, or faking notifications in application tests (chime-notifications)."
metadata:
  purpose: "Teach adapters that are cold until acquired, translate one SDK and nothing more, say only what the SDK said, remove every listener, and are proved with the conformance suite and with tests of what it cannot see."
  type: core
  library: "@priemskiyyy/chime"
  library_version: "0.2.2"
sources:
  - src/utils/createNotificationAdapter.ts
  - src/types/AdapterContext.ts
  - src/types/AdapterDescriptor.ts
  - src/types/AdapterSink.ts
  - src/types/NativePorts.ts
  - src/types/NativeObservation.ts
  - src/testing/testNotificationAdapter.ts
  - priemskiyyy/chime:docs/writing-an-adapter.md
requires:
  - chime-notifications
---

# Writing a notification adapter

An adapter translates one SDK and nothing more. The core owns validation, the queue, the order of commands, deadlines, the permission check and the claim on the SDK. Read the source of the SDK version that you pin, the native part too, before you map anything: its declarations do not say when an event comes or who gets it.

## Rules

- Nothing touches the SDK before `acquire` runs, and every listener is given back (see Setup).
- Declare only what works on this platform, and claim every SDK object whose listeners or slots you take (see Setup).
- Say what the SDK said, and let a failure be one (see Ports say what the SDK said).
- Import the SDK as a type only, and take it as `sdk`.

## Setup

```ts
import { createNotificationAdapter } from "@priemskiyyy/chime";
import type {
  NativeInteraction,
  NativeObservation,
  PermissionState,
  RegistrationState,
} from "@priemskiyyy/chime";

export type PagerMessage = {
  id: string;
  title?: string;
  data?: { chime?: string };
};

export type PagerLike = {
  onMessage: (listener: (message: PagerMessage) => void) => () => void;
  onTap: (listener: (message: PagerMessage) => void) => () => void;
  onToken: (listener: (token: string) => void) => () => void;
  getToken: () => Promise<string>;
  getLaunchMessage: () => Promise<PagerMessage | null>;
  getPermission: () => Promise<"on" | "off" | "never-asked">;
  show: (notification: {
    id: string;
    title: string;
    data: { chime: string };
  }) => Promise<void>;
};

export type PagerEndpoint = {
  provider: "pager";
  kind: "pager-token";
  value: string;
};

const getRegistration = (value: string): RegistrationState<PagerEndpoint> => ({
  endpoints: [{ provider: "pager", kind: "pager-token", value }],
  freshness: "current",
  subscription: "not-applicable",
});

const getObservation = (
  message: PagerMessage,
  provenance: "live" | "initial",
): NativeObservation<PagerMessage> => ({
  payload: message.data?.chime,
  content: message.title === undefined ? {} : { title: message.title },
  native: message,
  ref: null,
  origin: "remote",
  occurrence: { id: message.id, confidence: "native" },
  provenance,
  presentation: "provider-controlled",
  expires: null,
});

const getPress = (
  message: PagerMessage,
  provenance: "live" | "initial",
): NativeInteraction<PagerMessage> => ({
  ...getObservation(message, provenance),
  kind: "press",
  action: null,
  input: undefined,
});

const AUTHORIZATION = {
  on: "authorized",
  off: "denied",
  "never-asked": "not-determined",
} satisfies Record<string, PermissionState["authorization"]>;

export const pager = <TSdk extends PagerLike>({ sdk }: { sdk: TSdk }) =>
  createNotificationAdapter<TSdk, PagerEndpoint, PagerMessage>({
    native: sdk,
    descriptor: {
      id: "pager",
      operations: [
        "permission.read",
        "push.register",
        "push.refresh",
        "display",
      ],
      resources: [{ key: sdk, name: "chime.notifications" }],
      actions: { foreground: false, background: false, text: false },
    },
    acquire: (context) => {
      const closed = { ports: {}, ready: Promise.resolve() };

      context.cleanup(
        sdk.onMessage((message) => {
          context.sink.foreground(getObservation(message, "live"));
        }),
      );

      // Some SDKs call a new listener at once, and the application can end the Chime in there.
      if (!context.active()) {
        return closed;
      }

      context.cleanup(
        sdk.onTap((message) => {
          context.sink.interaction(getPress(message, "live"));
        }),
      );

      if (!context.active()) {
        return closed;
      }

      context.cleanup(
        sdk.onToken((token) => {
          context.sink.registration(getRegistration(token));
        }),
      );

      const readToken = async () => getRegistration(await sdk.getToken());

      return {
        ready: Promise.resolve(),
        ports: {
          initial: async () => {
            const message = await sdk.getLaunchMessage();

            if (message === null) {
              return null;
            }

            return getPress(message, "initial");
          },
          permissions: {
            read: async () => {
              const authorization = AUTHORIZATION[await sdk.getPermission()];

              return {
                authorization,
                canAsk: "unknown",
                settings: {
                  alert: "unknown",
                  sound: "unknown",
                  badge: "unknown",
                },
              };
            },
          },
          push: { register: readToken, refresh: readToken },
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

- Register each removal with `context.cleanup` as you add the listener, in the same tick. After an `await` the Chime can be over, and the listener stays for the life of the process.
- Hand `request.envelope` to the SDK as it is, under `chime`, and read it back from there.
- The three type parameters are the SDK, the endpoint (`never` without push) and the SDK's event, which becomes `native` of a `received` event.
- `ready` is for setup that has to be done first, such as a channel. When it rejects, the start fails.
- When the platforms differ, take `platform: PlatformOS`, narrow it with `readPlatform(platform, "pager")`, and declare only what works there.

## Core Patterns

### Ports say what the SDK said

- A call that throws becomes `NATIVE_REJECTION`, and the application sees the raw error through `onNativeError`. When you catch it, nobody does.
- A slow call stays pending. The core ends the wait, answers `unknown`, and clears the doubt when your promise settles late.
- `denied` blocks every `display`. Say it only for a known denial. What the SDK does not tell is `unknown`, and a failed read rejects.
- `{ status: "rejected", error }` is for what you refuse yourself, with `new ChimeError({ code, operation })`. The SDK's own words never go into it.
- Return only references that you own from the lists: `decodeNotificationRef(id, context)` answers `null` for the others.

### The tap that launched the app

- `initial` is read once in each start, and once more when a push had started the JavaScript before anybody opened the app. Many SDKs hand the tap out only once, so do not read it for anything else, and do not read it in `acquire`.
- An SDK that reports the same tap to a listener as well needs the same occurrence id on both ways, and `provenance: "initial"` on this one. Chime keeps one of them.

### Occurrence ids

| What the SDK gives                                              | `confidence` |
| --------------------------------------------------------------- | ------------ |
| An id that the provider made for this one delivery              | `native`     |
| Your own request id with its date                               | `correlated` |
| The id of the notification, which a second one can have as well | `heuristic`  |
| Nothing                                                         | `null`       |

A repeat with a `native` id is dropped for a day. When you say `native` for an id that comes again, a real second tap is lost in silence.

### One half of a pair

In `combine({ transport, presenter })` the transport owns the token and the presenter owns display and every tap. Write both halves as if they were alone. `combine` drops the taps of the transport, also a tap on a push that the system showed itself and of which the presenter knows nothing. Say in the README that the pair wants messages without a text of their own.

### Prove it

<!-- snippet: fragment -->

```ts
import { testNotificationAdapter } from "@priemskiyyy/chime/testing";
import { createFakePager } from "src/fakePager.fixture";
import { pager } from "src/pager";

testNotificationAdapter("pager", () => {
  const fake = createFakePager();

  return {
    adapter: pager({ sdk: fake.sdk }),
    emit: () => fake.deliver({ id: "m1" }),
    listeners: () => fake.listeners.size,
  };
});
```

The suite sees that construction is cold, that each declared operation has a port and each port is declared, and that nothing is left after the end. It does not see a wrong mapping. Write a test for each of these yourself:

- the launch tap alone, and beside the same tap from the listener,
- a token that changes while `getToken` is still open,
- a permission read that fails, which must not read `denied`,
- a call that rejects, whose words must not be in the `ChimeError`,
- an application that disposes the Chime inside of each callback.

Model the fake on a named version of the SDK, with what is inconvenient in it, and let a `*.contracts.ts` file assign the real SDK to your `Like` type. A fake is no device, and the README says so.

## Common Mistakes

### A token read that wins over a newer event

Wrong: keeping the last token in the adapter and answering from it. Report the event through `sink.registration` at once, and answer `push.refresh` from the SDK. The core keeps the newer one.
