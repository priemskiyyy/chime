import { Chime, ChimeError, notification } from "@priemskiyyy/chime";
import type {
  NativeInteraction,
  NotificationAdapter,
  NotificationSchema,
  PermissionSnapshot,
  PermissionState,
  RegistrationState,
  StartupReport,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { StrictMode, useState } from "react";
import type { PropsWithChildren } from "react";
import { ChimeProvider } from "src/context/ChimeProvider";
import { useChime } from "src/hooks/useChime";
import { useChimeStatus } from "src/hooks/useChimeStatus";
import { useNotificationBadge } from "src/hooks/useNotificationBadge";
import { useNotificationConsumer } from "src/hooks/useNotificationConsumer";
import { useNotificationEvent } from "src/hooks/useNotificationEvent";
import { useNotificationInteractions } from "src/hooks/useNotificationInteractions";
import { useNotificationPermission } from "src/hooks/useNotificationPermission";
import { usePushRegistration } from "src/hooks/usePushRegistration";
import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

afterEach(cleanup);

const schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: { open: { title: "Open", execution: "foreground" } },
  }),
};

const create = () => {
  const mock = createMockAdapter();

  const chime = new Chime<NotificationSchema, NotificationAdapter>({
    adapter: mock.adapter,
    schema,
  });

  const wrapper = ({ children }: PropsWithChildren) => (
    <ChimeProvider chime={chime}>{children}</ChimeProvider>
  );

  return { mock, chime, wrapper };
};

const defer = <TValue,>() => {
  let resolve = (_value: TValue) => {};

  const promise = new Promise<TValue>((done) => {
    resolve = done;
  });

  return { promise, resolve };
};

const rotated: RegistrationState<{
  provider: "mock";
  kind: "mock-token";
  value: string;
}> = {
  endpoints: [{ provider: "mock", kind: "mock-token", value: "rotated" }],
  freshness: "current",
  subscription: "not-applicable",
};

const press: NativeInteraction = {
  payload:
    '{"v":1,"type":"message","event":{"id":"event-1"},"data":{"conversation":{"id":"conversation-1"}}}',
  content: { title: "New message" },
  native: {},
  ref: null,
  origin: "remote",
  occurrence: { id: "occurrence-1", confidence: "native" },
  provenance: "live",
  presentation: "provider-controlled",
  expires: null,
  kind: "press",
  action: null,
  input: undefined,
};

test("every hook fails outside a provider, with a message that says what to do", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  const hooks: (() => unknown)[] = [
    useChime,
    useChimeStatus,
    useNotificationPermission,
    usePushRegistration,
    useNotificationInteractions,
    useNotificationBadge,
    () => useNotificationEvent("error", () => {}),
    () => useNotificationConsumer(() => {}),
  ];

  for (const hook of hooks) {
    expect(() => renderHook(hook)).toThrow(
      expect.objectContaining({
        name: "ChimeError",
        code: "INVALID_CONFIGURATION",
        operation: "useChime",
        message:
          "Chime hooks must be used within a ChimeProvider. Render <ChimeProvider chime={chime}> above the component. (useChime)",
      }),
    );
  }
});

test("useChime returns the nearest provider's Chime", () => {
  const outer = create();
  const inner = create();

  const wrapper = ({ children }: PropsWithChildren) => (
    <ChimeProvider chime={outer.chime}>
      <ChimeProvider chime={inner.chime}>{children}</ChimeProvider>
    </ChimeProvider>
  );

  const { result } = renderHook(() => useChime(), { wrapper });

  expect(result.current).toBe(inner.chime);
});

test("mounting the provider and every hook, in Strict Mode, acquires nothing and disposes nothing", () => {
  const { mock, chime } = create();

  const View = () => {
    useChime();
    useChimeStatus();
    useNotificationPermission();
    usePushRegistration();
    useNotificationInteractions();
    useNotificationBadge();
    useNotificationEvent("registrationChanged", () => {});

    return null;
  };

  const { unmount } = render(
    <StrictMode>
      <ChimeProvider chime={chime}>
        <View />
      </ChimeProvider>
    </StrictMode>,
  );

  unmount();
  expect(mock.calls).toEqual({
    acquire: 0,
    dispose: 0,
    permission: 0,
    registration: 0,
    background: 0,
  });
  expect(chime.status.get().state).toBe("idle");
  chime.dispose();
});

test("the status renders once per change, from idle to disposed", async () => {
  const { mock, chime, wrapper } = create();
  const ready = defer<undefined>();

  mock.controls.ready = () => ready.promise;

  const renders = vi.fn();

  const { result } = renderHook(
    () => {
      const status = useChimeStatus();

      renders(status.state);

      return status;
    },
    { wrapper },
  );

  expect(result.current).toBe(chime.status.get());

  let started: Promise<StartupReport> = Promise.resolve({ status: "active" });

  act(() => {
    started = chime.start();
  });
  expect(renders.mock.calls).toEqual([["idle"], ["starting"]]);

  await act(async () => {
    ready.resolve(undefined);
    await started;
  });
  expect(renders.mock.calls).toEqual([["idle"], ["starting"], ["active"]]);
  expect(result.current).toBe(chime.status.get());

  act(() => chime.dispose());
  expect(renders.mock.calls.at(-1)).toEqual(["disposed"]);
  expect(renders).toHaveBeenCalledTimes(4);
});

test("the permission renders once per change, and a hook never asks the user", async () => {
  const { mock, chime, wrapper } = create();
  const read = defer<PermissionState>();

  await act(() => chime.start());
  mock.controls.permission = () => read.promise;

  const renders = vi.fn();

  const { result } = renderHook(
    () => {
      const permission = useNotificationPermission();

      renders(permission.refreshing);

      return permission;
    },
    { wrapper },
  );

  expect(result.current).toBe(chime.permissions.get());
  renders.mockClear();

  let refreshed: Promise<PermissionSnapshot> = Promise.resolve(
    chime.permissions.get(),
  );

  act(() => {
    refreshed = chime.permissions.refresh();
  });
  expect(renders.mock.calls).toEqual([[true]]);

  await act(async () => {
    read.resolve({
      authorization: "denied",
      canAsk: "no",
      settings: { alert: "disabled", sound: "disabled", badge: "disabled" },
    });
    await refreshed;
  });
  expect(renders.mock.calls).toEqual([[true], [false]]);
  expect(result.current).toMatchObject({ authorization: "denied" });
  expect(result.current).toBe(chime.permissions.get());
  expect(mock.calls.permission).toBe(0);
});

test("the push registration renders once per change, and a hook never registers", async () => {
  const { mock, chime, wrapper } = create();

  await act(() => chime.start());

  const renders = vi.fn();

  const { result } = renderHook(
    () => {
      const push = usePushRegistration();

      renders(push.endpoints.map(({ value }) => value));

      return push;
    },
    { wrapper },
  );

  expect(result.current).toBe(chime.push.get());
  expect(result.current.endpoints).toEqual([]);
  renders.mockClear();

  act(() => mock.rotate(rotated));
  expect(renders.mock.calls).toEqual([[["rotated"]]]);
  expect(result.current).toBe(chime.push.get());
  expect(mock.calls.registration).toBe(0);
});

test("the interactions render once per change, as summaries without data", async () => {
  const { mock, chime, wrapper } = create();

  await act(() => chime.start());

  const renders = vi.fn();

  const { result } = renderHook(
    () => {
      const interactions = useNotificationInteractions();

      renders(interactions.length);

      return interactions;
    },
    { wrapper },
  );

  expect(result.current).toBe(chime.interactions.get());
  expect(result.current).toEqual([]);
  renders.mockClear();

  await act(async () => {
    mock.interaction(press);
  });
  expect(renders.mock.calls).toEqual([[1]]);
  expect(result.current).toBe(chime.interactions.get());
  expect(result.current[0]).toMatchObject({
    type: "message",
    kind: "press",
    state: "pending",
  });
  expect(JSON.stringify(result.current)).not.toContain("conversation-1");
});

test("the badge renders once per change, and a hook never reads or writes it", async () => {
  const { chime, wrapper } = create();

  await act(() => chime.start());

  const renders = vi.fn();

  const { result } = renderHook(
    () => {
      const badge = useNotificationBadge();

      renders(badge.status, badge.value, badge.refreshing);

      return badge;
    },
    { wrapper },
  );

  expect(result.current).toEqual({
    status: "uninitialized",
    value: null,
    checked: null,
    refreshing: false,
    error: null,
  });
  expect(result.current).toBe(chime.badge.get());
  renders.mockClear();

  await act(() => chime.badge.refresh());
  expect(renders.mock.calls).toEqual([
    ["uninitialized", null, true],
    ["ready", 0, false],
  ]);

  await act(() => chime.badge.set(3));
  expect(renders.mock.calls).toHaveLength(3);
  expect(renders.mock.calls[2]).toEqual(["ready", 3, false]);
  expect(result.current).toMatchObject({ status: "ready", value: 3 });
  expect(result.current).toBe(chime.badge.get());
});

test("a component renders again only for the hook whose value changed", async () => {
  const { mock, chime } = create();

  await act(() => chime.start());

  const badge = vi.fn();
  const push = vi.fn();

  const Badge = () => {
    badge(useNotificationBadge().value);

    return null;
  };

  const Push = () => {
    push(usePushRegistration().endpoints.length);

    return null;
  };

  render(
    <ChimeProvider chime={chime}>
      <Badge />
      <Push />
    </ChimeProvider>,
  );
  badge.mockClear();
  push.mockClear();

  act(() => mock.rotate(rotated));
  expect(push).toHaveBeenCalledTimes(1);
  expect(badge).not.toHaveBeenCalled();
});

test("the event handler is always the latest committed one, and subscribes once", async () => {
  const { chime, mock, wrapper } = create();
  const on = vi.spyOn(chime.events, "on");
  const seen: number[] = [];

  const { rerender } = renderHook(
    ({ version }) =>
      useNotificationEvent("registrationChanged", () => {
        seen.push(version);
      }),
    { initialProps: { version: 1 }, wrapper },
  );

  await act(() => chime.start());
  act(() => mock.rotate(rotated));
  expect(seen).toEqual([1]);

  rerender({ version: 2 });
  rerender({ version: 3 });
  act(() => mock.rotate({ ...rotated, freshness: "stale" }));
  expect(seen).toEqual([1, 3]);
  expect(on).toHaveBeenCalledTimes(1);
});

test("the event handler receives the payload of its event, and a new name resubscribes", async () => {
  const { chime, mock, wrapper } = create();
  const registrations = vi.fn();
  const errors = vi.fn();

  const initial: { name: "registrationChanged" | "error" } = {
    name: "registrationChanged",
  };

  const { rerender } = renderHook(
    ({ name }) =>
      useNotificationEvent(name, (event) => {
        if ("endpoints" in event) {
          registrations(event.endpoints);

          return;
        }

        if ("error" in event) {
          errors(event.error.code);
        }
      }),
    {
      initialProps: initial,
      wrapper,
    },
  );

  await act(() => chime.start());
  expect(errors).not.toHaveBeenCalled();

  act(() => mock.rotate(rotated));
  expect(registrations).toHaveBeenCalledWith(rotated.endpoints);

  rerender({ name: "error" });
  registrations.mockClear();
  act(() => mock.rotate({ ...rotated, freshness: "stale" }));
  expect(registrations).not.toHaveBeenCalled();

  const [sink] = mock.raw.sinks;

  act(() =>
    sink?.error(
      new ChimeError({ code: "NATIVE_REJECTION", operation: "late" }),
    ),
  );
  expect(errors).toHaveBeenCalledWith("NATIVE_REJECTION");
});

test("the event handler is called once per event in Strict Mode, and not after unmount", async () => {
  const { chime, mock } = create();
  const handler = vi.fn();

  const { unmount } = renderHook(
    () => useNotificationEvent("registrationChanged", handler),
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <StrictMode>
          <ChimeProvider chime={chime}>{children}</ChimeProvider>
        </StrictMode>
      ),
    },
  );

  await act(() => chime.start());
  act(() => mock.rotate(rotated));
  expect(handler).toHaveBeenCalledOnce();

  unmount();
  mock.rotate({ ...rotated, freshness: "stale" });
  expect(handler).toHaveBeenCalledOnce();
});

test("unmounting releases every subscription the hooks made", async () => {
  const { chime, mock, wrapper } = create();

  const { unmount } = renderHook(
    () => [
      useChimeStatus(),
      useNotificationPermission(),
      usePushRegistration(),
      useNotificationInteractions(),
      useNotificationBadge(),
    ],
    { wrapper },
  );

  unmount();

  const status = vi.fn();
  const push = vi.fn();

  chime.status.subscribe(status);
  chime.push.subscribe(push);
  await chime.start();
  mock.rotate(rotated);

  expect(status).toHaveBeenCalled();
  expect(push).toHaveBeenCalledOnce();
});

test("a component shows the live values it reads", async () => {
  const { chime } = create();

  const View = () => {
    const status = useChimeStatus();
    const badge = useNotificationBadge();

    return <span>{`${status.state}/${String(badge.value)}`}</span>;
  };

  render(
    <ChimeProvider chime={chime}>
      <View />
    </ChimeProvider>,
  );
  expect(screen.getByText("idle/null")).toBeDefined();

  await act(() => chime.start());
  await act(() => chime.badge.set(2));
  expect(screen.getByText("active/2")).toBeDefined();
});

test("a component renders through a provider over the mock: endpoints, events and the consumer", async () => {
  const { chime, mock } = create();
  const handled = vi.fn();

  const View = () => {
    const push = usePushRegistration();
    const [last, setLast] = useState("none");

    useNotificationEvent("interaction", ({ interaction }) => {
      setLast(`${interaction.type}:${interaction.kind}`);
    });
    useNotificationConsumer(handled);

    const endpoints = push.endpoints.map(
      ({ provider, value }) => `${provider}:${value}`,
    );

    return <span>{`${endpoints.join(",")}/${last}`}</span>;
  };

  render(
    <ChimeProvider chime={chime}>
      <View />
    </ChimeProvider>,
  );
  await act(() => chime.start());
  act(() => mock.rotate(rotated));
  await act(async () => {
    mock.interaction(press);
  });

  expect(screen.getByText("mock:rotated/message:press")).toBeDefined();
  expect(handled).toHaveBeenCalledOnce();
});

const second: NativeInteraction = {
  ...press,
  occurrence: { id: "occurrence-2", confidence: "native" },
};

test("the consumer registers once per Chime, receives the interactions and frees the slot on unmount", async () => {
  const { chime, mock, wrapper } = create();
  const consume = vi.spyOn(chime.interactions, "consume");
  const handled = vi.fn<(interaction: unknown) => void>();

  const { unmount } = renderHook(() => useNotificationConsumer(handled), {
    wrapper,
  });

  await act(() => chime.start());
  await act(async () => {
    mock.interaction(press);
  });
  expect(handled.mock.calls.map(([interaction]) => interaction)).toMatchObject([
    { type: "message", kind: "press" },
  ]);
  expect(consume).toHaveBeenCalledOnce();
  expect(chime.interactions.get()).toEqual([]);

  unmount();
  chime.interactions.consume(() => {}, { ready: true }).dispose();
});

test("a consumer unmounted before its registration microtask never registers", async () => {
  const { chime, wrapper } = create();
  const consume = vi.spyOn(chime.interactions, "consume");

  const { unmount } = renderHook(() => useNotificationConsumer(() => {}), {
    wrapper,
  });

  unmount();
  await act(async () => {});
  expect(consume).not.toHaveBeenCalled();
});

test("the consumer calls the latest handler and a new handler registers nothing", async () => {
  const { chime, mock, wrapper } = create();
  const consume = vi.spyOn(chime.interactions, "consume");
  const seen: number[] = [];

  const { rerender } = renderHook(
    ({ version }) =>
      useNotificationConsumer(() => {
        seen.push(version);
      }),
    { initialProps: { version: 1 }, wrapper },
  );

  await act(() => chime.start());
  rerender({ version: 2 });
  rerender({ version: 3 });
  await act(async () => {
    mock.interaction(press);
  });
  expect(seen).toEqual([3]);
  expect(consume).toHaveBeenCalledOnce();
});

test("a running attempt is not aborted by a new handler or a new render", async () => {
  const { chime, mock, wrapper } = create();
  const consume = vi.spyOn(chime.interactions, "consume");
  const gate = defer<undefined>();
  const signals: AbortSignal[] = [];

  const { rerender } = renderHook(
    ({ version }) =>
      useNotificationConsumer((_interaction, { signal }) => {
        signals.push(signal);

        if (version === 1) {
          return gate.promise;
        }

        return undefined;
      }),
    { initialProps: { version: 1 }, wrapper },
  );

  await act(() => chime.start());
  await act(async () => {
    mock.interaction(press);
  });
  expect(chime.interactions.get()).toMatchObject([{ state: "handling" }]);

  rerender({ version: 2 });
  rerender({ version: 2 });
  expect(signals[0]?.aborted).toBe(false);
  expect(consume).toHaveBeenCalledOnce();

  await act(async () => {
    gate.resolve(undefined);
  });
  expect(chime.interactions.get()).toEqual([]);
  expect(signals).toHaveLength(1);
});

test("a change of ready or scope registers again, and abandons a running attempt exactly as a forwarded change did", async () => {
  const { chime, mock, wrapper } = create();
  const consume = vi.spyOn(chime.interactions, "consume");
  const signals: AbortSignal[] = [];

  const { rerender } = renderHook(
    ({ ready, scope }) =>
      useNotificationConsumer(
        (_interaction, { signal }) => {
          signals.push(signal);

          return new Promise<undefined>(() => {});
        },
        { ready, scope },
      ),
    { initialProps: { ready: false, scope: "alice" }, wrapper },
  );

  await act(() => chime.start());
  await act(async () => {
    mock.interaction(press);
  });
  expect(signals).toEqual([]);
  expect(chime.interactions.get()).toMatchObject([{ state: "pending" }]);

  rerender({ ready: true, scope: "alice" });
  await act(async () => {});
  expect(signals).toHaveLength(1);
  expect(chime.interactions.get()).toMatchObject([{ state: "handling" }]);

  rerender({ ready: true, scope: "bob" });
  await act(async () => {
    mock.interaction(second);
  });
  expect(signals[0]?.aborted).toBe(true);
  expect(signals).toHaveLength(2);
  expect(chime.interactions.get()).toMatchObject([
    { state: "handling", attempts: 1 },
  ]);
  expect(consume).toHaveBeenCalledTimes(3);
});

test("a press that waits for a person who signs out never reaches the next one", async () => {
  const { chime, mock, wrapper } = create();
  const handled = vi.fn();

  const { rerender } = renderHook(
    ({ ready, scope }) => useNotificationConsumer(handled, { ready, scope }),
    { initialProps: { ready: false, scope: "alice" }, wrapper },
  );

  await act(() => chime.start());
  await act(async () => {
    mock.interaction(press);
  });
  expect(chime.interactions.get()).toMatchObject([{ state: "pending" }]);

  rerender({ ready: true, scope: "bob" });
  await act(async () => {});

  expect(handled).not.toHaveBeenCalled();
  expect(chime.interactions.get()).toEqual([]);
});

test("in Strict Mode the second mount registers cleanly and each interaction is handled once", async () => {
  const { chime, mock } = create();
  const consume = vi.spyOn(chime.interactions, "consume");
  const handled = vi.fn();

  const Consumer = () => {
    useNotificationConsumer(handled);

    return null;
  };

  const { unmount } = render(
    <StrictMode>
      <ChimeProvider chime={chime}>
        <Consumer />
      </ChimeProvider>
    </StrictMode>,
  );

  await act(() => chime.start());
  await act(async () => {
    mock.interaction(press);
  });
  expect(consume).toHaveBeenCalledOnce();
  expect(handled).toHaveBeenCalledOnce();

  unmount();
  chime.interactions.consume(() => {}, { ready: true }).dispose();
});

test("in Strict Mode a press queued before the consumer mounts runs its handler once and is not abandoned", async () => {
  const { chime, mock } = create();
  const gate = defer<undefined>();
  const signals: AbortSignal[] = [];

  await chime.start();
  mock.interaction(press);
  await act(async () => {});
  expect(chime.interactions.get()).toMatchObject([{ state: "pending" }]);

  const Consumer = () => {
    useNotificationConsumer((_interaction, { signal }) => {
      signals.push(signal);

      return gate.promise;
    });

    return null;
  };

  render(
    <StrictMode>
      <ChimeProvider chime={chime}>
        <Consumer />
      </ChimeProvider>
    </StrictMode>,
  );
  await act(async () => {});
  expect(signals).toHaveLength(1);
  expect(signals[0]?.aborted).toBe(false);
  expect(chime.interactions.get()).toMatchObject([
    { state: "handling", attempts: 1 },
  ]);

  await act(async () => {
    gate.resolve(undefined);
  });
  expect(chime.interactions.get()).toEqual([]);
});

test("a second consumer surfaces the core conflict error unchanged, after it mounts", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  const { chime, wrapper } = create();

  const Consumer = () => {
    useNotificationConsumer(() => {});

    return null;
  };

  await act(async () => {
    render(<Consumer />, { wrapper });
  });
  await expect(
    act(async () => {
      render(<Consumer />, { wrapper });
    }),
  ).rejects.toThrow(
    expect.objectContaining({
      name: "ChimeError",
      code: "INTERACTION_CONSUMER_CONFLICT",
      operation: "interactions.consume",
      message:
        "An interaction consumer is already registered. (interactions.consume)",
    }),
  );
  chime.dispose();
});

test("the permission hook re-renders for a change a command found, and not for a command that found none", async () => {
  const { mock, chime, wrapper } = create();
  let renders = 0;

  const { result } = renderHook(
    () => {
      renders += 1;

      return useNotificationPermission();
    },
    { wrapper },
  );

  await act(() => chime.start());
  expect(result.current.authorization).toBe("authorized");

  const display = (id: string) =>
    act(() =>
      chime.display({
        id,
        type: "message",
        data: { conversation: { id } },
        content: { title: id },
      }),
    );

  mock.permission.set("denied");
  await display("a");
  expect(result.current.authorization).toBe("denied");

  mock.permission.set("authorized");

  const before = renders;

  await display("b");
  expect(result.current.authorization).toBe("authorized");
  expect(renders - before).toBe(1);

  const unchanged = renders;

  await display("c");
  await display("d");
  expect(renders - unchanged).toBe(0);
});
