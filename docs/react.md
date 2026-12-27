---
description: "Use Chime in React and React Native: a provider that starts nothing, typed hooks for status, permission, push registration, interactions and the badge, a hook that consumes presses, hydration and tests."
---

# React

`@priemskiyyy/chime-react` is a provider and a set of hooks over the Chime's observables. It holds no notification logic: every value is the core's snapshot, read with `useSyncExternalStore`, and every action is a method you call on the Chime. One hook, `useNotificationConsumer`, registers the interaction consumer for you.

```sh
pnpm add @priemskiyyy/chime @priemskiyyy/chime-react
```

It needs React 19.2 or newer and `@priemskiyyy/chime` 0.1.

## Set up

Create the Chime once, register its type, start it where the application boots, and publish it:

```tsx
import { Chime } from "@priemskiyyy/chime";
import { ChimeProvider } from "@priemskiyyy/chime-react";

export const chime = new Chime({ adapter, schema });

declare module "@priemskiyyy/chime-react" {
  interface Register {
    chime: typeof chime;
  }
}

chime.start().then((startup) => {
  if (startup.status === "failed") {
    console.warn(startup.error.code);
  }
});

export const Root = () => (
  <ChimeProvider chime={chime}>
    <Application />
  </ChimeProvider>
);
```

Do not `await` `start()` at module scope, and keep its promise to log a `failed` report, see [the lifecycle](api.md#lifecycle).

`ChimeProvider` only publishes the Chime. Mounting it starts nothing, unmounting it disposes nothing, and Strict Mode's double mount acquires no second native resource. Whoever constructs the Chime starts it and disposes it, so a navigation container that remounts never restarts the native runtime.

Without the `Register` augmentation TypeScript refuses a typed Chime on the provider, and the error carries one line that says how to register it (`Register your Chime first: declare module "@priemskiyyy/chime-react" { interface Register { chime: typeof chime } }`), so the registration cannot be forgotten. Registered, every hook is typed by your schema and your adapter: an event's `notification` is the union of your schema, the interaction a consumer receives narrows by `type`, `action` and `input`, and the endpoints are the adapter's.

On the web, choose the adapter by platform and let the web bundle run on the mock, see [the web](getting-started.md#on-the-web). `Register` types the hooks by whichever Chime you build.

## Hooks

No hook takes a Chime. Each reads the nearest provider, and throws a `ChimeError` with the code `INVALID_CONFIGURATION` when there is none.

| Hook                                                   | Returns                                                                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `useChime()`                                           | The provider's Chime, for calls such as `chime.permissions.request()`.                                                                           |
| `useChimeStatus()`                                     | The runtime, `{ state, error }`: `state` is `idle`, `starting`, `active`, `failed` or `disposed`.                                                |
| `useNotificationPermission()`                          | The last known operating system settings.                                                                                                        |
| `usePushRegistration()`                                | The push snapshot, with endpoints typed by the adapter.                                                                                          |
| `useNotificationInteractions()`                        | The interaction queue as summaries, without data or reply text.                                                                                  |
| `useNotificationBadge()`                               | The badge as last read or written: `uninitialized`, `ready` with its count, `error` (the count kept, in doubt) or `unsupported`, with `checked`. |
| `useNotificationEvent(name, handler)`                  | Nothing. Calls the handler for each event of that name.                                                                                          |
| `useNotificationConsumer(handler, { ready?, scope? })` | Nothing. Consumes the foreground presses and actions while mounted.                                                                              |

- Each value hook renders again once per change to its own value, and not when another value changes. `useNotificationPermission()` does not render again per command, because the permission check publishes only a change, see [the permission check](api.md#permission-check).
- `useNotificationEvent` subscribes once per Chime and event name and calls the latest committed handler, so an inline handler needs no `useCallback`. Unmounting removes the subscription. The payload is typed by the registered Chime, and `RegisteredEvents` is exported to type a handler written elsewhere, for example `RegisteredEvents["error"]`. With `registrationChanged` it is the hook form of [binding a device](recipes.md#bind-a-device-to-an-account).
- Only `useNotificationConsumer` acts, and only by registering the interaction consumer. No hook starts the runtime, asks for permission or registers for push. Observing creates no demand.

## Ask for permission

Permission is a settings screen, not a startup side effect. Read it passively and request it from a press:

```tsx
import { Linking, Pressable, Text } from "react-native";
import { useChime, useNotificationPermission } from "@priemskiyyy/chime-react";

export const EnableNotifications = () => {
  const chime = useChime();
  const permission = useNotificationPermission();

  if (permission.authorization === "authorized") {
    return null;
  }

  if (permission.authorization === "denied" && permission.canAsk === "no") {
    return (
      <Pressable onPress={() => Linking.openSettings()}>
        <Text>Open settings</Text>
      </Pressable>
    );
  }

  return (
    <Pressable onPress={() => chime.permissions.request()}>
      <Text>Enable notifications</Text>
    </Pressable>
  );
};
```

Settings raises no event, so the snapshot follows it only when Chime reads again: give the Chime an `execution` option, or call `chime.permissions.refresh()` on resume and after `Linking.openSettings()`, see [the permission](api.md#permission).

`unknown` is a real value: before the first read, and after a failed one, `authorization` is not a denial. Show a neutral state for it rather than a warning. `canAsk` is `yes`, `no` or `unknown`, so the example compares it with `"no"` and asks in every other case: `request()` prompts where the OS still can and resolves the snapshot as it is where it cannot. `Linking.openSettings()` works with every adapter, while `chime.permissions.openSettings()` is [Notifee on Android only](adapters.md#what-each-one-implements).

## Consume interactions

Handling a press is the application's job, and exactly one place does it. Call `useNotificationConsumer` in one component near the navigation, and feed it readiness and the session:

```tsx
import { useNotificationConsumer } from "@priemskiyyy/chime-react";

export const InteractionCoordinator = ({
  ready,
  sessionKey,
}: {
  ready: boolean;
  sessionKey: string | null;
}) => {
  useNotificationConsumer(
    async (interaction, context) => {
      if (interaction.type === "message" && !context.signal.aborted) {
        await openConversation(interaction.data.conversationId);
      }
    },
    { ready, scope: sessionKey },
  );

  return null;
};
```

- The hook registers `chime.interactions.consume` from a microtask after it mounts and disposes the registration on unmount. Strict Mode's simulated unmount is over before either happens, so the consumer registers once, and a running handler goes on when a screen that suspended is shown again. The handler is the latest committed one, so an inline handler needs no `useCallback`, and a new one never interrupts an attempt that is running. Its return value follows [the core's handler](interactions.md#the-consumer). `RegisteredInteraction` is exported to type a handler written elsewhere.
- `ready` defaults to `true`. Set it `false` while navigation is not mounted or the session is still hydrating, and the queue holds every press. `scope` defaults to `null`; pass a session key as a string, new for each authenticated session even when the account id repeats. The core's `chime.interactions.consume` is the same with one difference: its `ready` is required.
- A change to `ready` or `scope` disposes the registration in the commit that brings it and registers a new one from a microtask, with the effects described in [the consumer](interactions.md#the-consumer). Turning `ready` off parks the running attempt as `uncertain`, and turning it on interrupts nothing, because nothing runs while it was off. A `scope` that changes from one key to another, or to `null`, drops the presses of the key it leaves, also the one whose handler runs, so neither a stale handler nor a waiting press opens something for the wrong account. Keep the key and turn `ready` off while the session only loads.
- A component that unmounts names nobody, so its scope stays: the same `scope` finds the presses that came meanwhile, and another one drops them.
- A hidden `<Activity>` gives the consumer back and takes it again when it is shown, so two tabs can each have one. A `<Suspense>` boundary that shows its fallback keeps the consumer and its running handler, so a handler can open a screen that still loads. While it is hidden React runs no effect of it, so a new `ready` or `scope` counts only once the screen is shown. Mount the consumer outside of a boundary that its own handler can suspend.
- The `execution` option pauses the queue while the app is behind another app, see [execution](interactions.md#execution).
- A Chime has one consumer. Mount this component once: a second `useNotificationConsumer`, or a second `chime.interactions.consume`, throws `INTERACTION_CONSUMER_CONFLICT`. The hook registers from a microtask, so the conflict surfaces one microtask after the second component mounts, thrown from that component, where an error boundary catches it.

`useNotificationInteractions()` shows what is waiting, for a badge or a debug screen. It never consumes.

## Server rendering and hydration

On the server and in the hydrating render the hooks read cold snapshots: status `idle`, permission and push `uninitialized` with no endpoints, an empty interaction queue and an `uninitialized` badge. They never throw, so hydration never mismatches, even when the Chime was started before the render. The live values appear right after hydration.

## Strict Mode and refresh

Strict Mode mounts, unmounts and mounts again. The provider and the hooks only subscribe and unsubscribe, so nothing native is acquired twice. With fast refresh, keep the Chime in a module that is not re-evaluated on every edit; a second Chime that starts over the same SDK object fails with `OWNERSHIP_CONFLICT` while the first is alive, which is the point of the ownership rule.

## Test components

Render under a `ChimeProvider` with a Chime over the mock, and drive the mock, see [application testing](testing.md):

```tsx
import { Chime } from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import {
  ChimeProvider,
  useNotificationPermission,
} from "@priemskiyyy/chime-react";
import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { expect, test } from "vitest";
import { schema } from "./schema";

test("the permission hook follows the system", async () => {
  const mock = createMockAdapter({ schema });
  const chime = new Chime({ adapter: mock.adapter, schema });

  const wrapper = ({ children }: PropsWithChildren) => (
    <ChimeProvider chime={chime}>{children}</ChimeProvider>
  );

  await chime.start();

  const { result } = renderHook(() => useNotificationPermission(), {
    wrapper,
  });

  await act(async () => {
    await chime.permissions.refresh();
  });

  expect(result.current.authorization).toBe("authorized");
});
```

Changes that arrive after the render update React outside an event, so wrap them in `act`. The example uses `@testing-library/react`; `@testing-library/react-native` has the same `renderHook` and `act`.

::: tip Registered applications
`ChimeProvider` accepts a Chime over the registered schema and any adapter, so the example above type-checks in a project that augments `Register`, with no second `tsconfig` and no change to the augmentation. A Chime over another schema is refused. Type a helper that takes the Chime as `Chime<typeof schema, NotificationAdapter>`: a mock-backed Chime is not assignable to `typeof chime` of your real adapter, see [application testing](testing.md#assert-what-was-submitted). The adapter is not checked: the hooks keep typing the endpoints of `usePushRegistration`, the `native` of `useNotificationEvent` and `useChime().native` by the registered adapter, so over the mock they hold the mock's values under the registered adapter's types. Do not read an SDK-specific field of those in a component you also mount over the mock.
:::
