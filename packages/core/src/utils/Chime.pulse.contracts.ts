import type { LifecycleState, Pulse } from "@priemskiyyy/pulse";
import type { AppStateLike } from "@priemskiyyy/pulse/react-native";
import { createMockAdapter } from "src/mock/createMockAdapter";
import type { ExecutionContext } from "src/types/ExecutionContext";
import type { ObservableValue } from "src/types/ObservableValue";
import { Chime } from "src/utils/Chime";
import { expectTypeOf } from "vitest";
import { z } from "zod";

declare const pulse: Pulse;
declare const appState: AppStateLike;

// Chime does not depend on Pulse, so nothing but this says that the two shapes stay the same.
expectTypeOf<ExecutionContext>().toEqualTypeOf<LifecycleState>();
expectTypeOf(pulse.state).toExtend<ObservableValue<ExecutionContext>>();

const schema = { message: z.string() };
const { adapter } = createMockAdapter();

export const chime = new Chime({ schema, adapter, execution: pulse.state });

// @ts-expect-error The option is the state of a Pulse and not the Pulse.
new Chime({ schema, adapter, execution: pulse });

// @ts-expect-error React Native's AppState says nothing in this shape, so it goes through a Pulse.
new Chime({ schema, adapter, execution: appState });

new Chime({
  schema,
  adapter,
  execution: {
    // @ts-expect-error The shape of Chime 0.1 is gone.
    get: () => ({ runtime: "application", visibility: "active" }),
    subscribe: () => () => {},
  },
});

new Chime({
  schema,
  adapter,
  execution: {
    // @ts-expect-error A phase is one of three words.
    get: () => ({ phase: "active", interaction: "available" }),
    subscribe: () => () => {},
  },
});
