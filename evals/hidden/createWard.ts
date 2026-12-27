import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { createNotifications } from "src/createNotifications";
import { schema } from "src/schema";

/** Long enough for everything that needs no timer. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

const createSource = <TValue>(first: TValue) => {
  const listeners = new Set<() => void>();
  let value = first;

  return {
    get: () => value,
    set: (next: TValue) => {
      value = next;

      for (const listener of [...listeners]) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    listeners: () => listeners.size,
  };
};

/** One phone of the ward, with somebody who taps and a server that can be slow or fail. */
export const createWard = async ({
  person = "ann",
  isMounted = true,
}: { person?: string | null; isMounted?: boolean } = {}) => {
  const mock = createMockAdapter({ schema });
  const session = createSource(person === null ? null : { id: person });
  const mounted = createSource(isMounted);
  const opened: string[] = [];
  const bound: string[] = [];
  const loading: { id: string; finish: () => void }[] = [];
  const server = { isSlow: false, isDown: false };

  const notifications = createNotifications({
    adapter: mock.adapter,
    session,
    screens: {
      isMounted: mounted.get,
      subscribe: mounted.subscribe,
      openConversation: (id) => {
        opened.push(`${session.get()?.id ?? "nobody"} ${id}`);
      },
    },
    api: {
      loadConversation: async (id) => {
        if (server.isDown) {
          throw new Error("the server is down");
        }

        if (server.isSlow) {
          await new Promise<void>((resolve) => {
            loading.push({ id, finish: resolve });
          });
        }
      },
      bindDevice: async (id, token) => {
        bound.push(`${id} ${token}`);
      },
    },
  });

  await settle();

  let taps = 0;

  return {
    mock,
    notifications,
    opened,
    bound,
    loading,
    server,
    mount: () => mounted.set(true),
    signIn: async (id: string) => {
      session.set({ id });
      await settle();
    },
    signOut: async () => {
      session.set(null);
      await settle();
    },
    listeners: () => session.listeners() + mounted.listeners(),
    tap: async (conversationId: string, audience?: string) => {
      taps += 1;
      mock.interaction({
        payload: JSON.stringify({
          v: 1,
          type: "message",
          event: { id: `event-${taps}` },
          ...(audience === undefined
            ? {}
            : { audience: { user: { id: audience } } }),
          data: { conversationId },
        }),
        content: { title: "New message" },
        native: {},
        ref: null,
        origin: "remote",
        occurrence: { id: `tap-${taps}`, confidence: "native" },
        provenance: "live",
        presentation: "provider-controlled",
        expires: null,
        kind: "press",
        action: null,
        input: undefined,
      });
      await settle();
    },
  };
};
