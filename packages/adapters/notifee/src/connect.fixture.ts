import type { Event } from "@notifee/react-native";
import type {
  AdapterSink,
  ChimeError,
  NativeDefinition,
  NativeDefinitions,
  NativeInteraction,
  NativeObservation,
  NotificationAdapter,
} from "@priemskiyyy/chime";

export const connect = (
  adapter: NotificationAdapter<object, never, Event>,
  options: {
    namespace?: string;
    owner?: string;
    definitions?: NativeDefinitions;
    sink?: Partial<AdapterSink<never, Event>>;
  } = {},
) => {
  let active = true;
  const cleanups: Array<() => void> = [];
  const received: NativeObservation<Event>[] = [];
  const interactions: NativeInteraction<Event>[] = [];

  const background: Array<NativeObservation<Event> | NativeInteraction<Event>> =
    [];

  const errors: ChimeError[] = [];

  const connection = adapter.acquire({
    namespace: options.namespace ?? "app",
    owner: options.owner ?? adapter.descriptor.id,
    definitions: options.definitions ?? new Map<string, NativeDefinition>(),
    now: () => 1000,
    active: () => active,
    cleanup: (cleanup) => {
      cleanups.push(cleanup);
    },
    sink: {
      interaction: (event) => {
        interactions.push(event);
      },
      foreground: (event) => {
        received.push(event);

        return "delegate-original";
      },
      background: async (event) => {
        background.push(event);
      },
      registration: () => undefined,
      error: (error) => {
        errors.push(error);
      },
      ...options.sink,
    },
  });

  return {
    connection,
    received,
    interactions,
    background,
    errors,
    dispose: () => {
      active = false;

      for (const cleanup of cleanups.reverse()) {
        cleanup();
      }
    },
  };
};
