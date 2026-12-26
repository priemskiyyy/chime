# @priemskiyyy/chime-react

React and React Native hooks for [Chime](https://github.com/priemskiyyy/chime#readme): a provider that publishes one Chime, and hooks that observe the runtime status, the notification permission, the push registration, the interaction queue and the app badge. Observing never starts the runtime, asks for permission, registers for push or consumes an interaction; consuming is the job of `useNotificationConsumer` alone, and it only registers the consumer.

Pre-release. Native support is experimental. See the
[adapter setup](https://github.com/priemskiyyy/chime/blob/main/docs/adapters.md)
and the [verification matrix](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md).

## Installation

```sh
pnpm add @priemskiyyy/chime @priemskiyyy/chime-react
```

Peer ranges are in [choose an adapter](https://github.com/priemskiyyy/chime/blob/main/docs/adapters.md#packages-and-peers).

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

Do not `await` `start()` at module scope, and keep its promise to log a `failed` report, see [the lifecycle](https://github.com/priemskiyyy/chime/blob/main/docs/api.md#lifecycle). `ChimeProvider` only publishes the Chime: mounting it starts nothing, unmounting it disposes nothing, and Strict Mode's double mount acquires no second native resource. Whoever constructs the Chime starts it and disposes it.

Without the `Register` augmentation, TypeScript refuses a typed Chime on the provider, and the error says how to register it. Registered, every hook is typed by your schema and adapter.

## Hooks

`useChime`, `useChimeStatus`, `useNotificationPermission`, `usePushRegistration`, `useNotificationInteractions`, `useNotificationBadge` and `useNotificationEvent` observe: each value is the core's snapshot, read without starting the runtime, asking for permission, registering for push or consuming an interaction. No hook takes a Chime. Each reads the nearest provider and throws a `ChimeError` with code `INVALID_CONFIGURATION` when there is none. `useNotificationConsumer(handler, { ready, scope })` is the one hook that acts, and it only registers the interaction consumer. A Chime has one consumer, so a second one throws `INTERACTION_CONSUMER_CONFLICT` from the component one microtask after it mounts, where an error boundary catches it. `RegisteredEvents` and `RegisteredInteraction` type a handler written outside a hook. See [React](https://github.com/priemskiyyy/chime/blob/main/docs/react.md) for each hook.

## Caveats

- The provider accepts a Chime over the registered schema and any adapter, so a test mounts a component over the mock. A Chime over another schema is refused. The adapter is not checked, so over the mock the endpoints, the native payload of a live event and `useChime().native` hold the mock's values under the registered adapter's types: do not read an SDK-specific field of those in a component you also mount over the mock.
- On the server and the hydrating render, the hooks read cold snapshots and never throw, so hydration never mismatches. The live values appear right after hydration.

## Tests

**Ran**: the hooks under real React in jsdom: passivity outside the provider, snapshots following changes, no listener left after unmount, Strict Mode acquiring nothing twice, and a server render with its hydration, on the React the lockfile pins and on the floor of the peer range. **Did not run**: React Native's renderer, or a device. See the [verification matrix](https://github.com/priemskiyyy/chime/blob/main/docs/verification.md).

## License

[MIT](https://github.com/priemskiyyy/chime/blob/main/LICENSE)
