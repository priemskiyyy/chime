import { Chime } from "@priemskiyyy/chime";
import type { ExecutionContext, ObservableValue } from "@priemskiyyy/chime";
import { oneSignal } from "@priemskiyyy/chime-onesignal";
import { Pulse } from "@priemskiyyy/pulse";
import type { LifecycleState } from "@priemskiyyy/pulse";
import { reactNative } from "@priemskiyyy/pulse/react-native";
import { AppState, Platform } from "react-native";
import type { OneSignal } from "react-native-onesignal";
import { expectTypeOf } from "vitest";

import { schema } from "tests/types/schema";

declare const sdk: typeof OneSignal;

const pulse = new Pulse({
  adapter: reactNative({ appState: AppState, platform: Platform.OS }),
});

// Chime does not depend on Pulse, so nothing but this says that the two shapes stay the same.
expectTypeOf<ExecutionContext>().toEqualTypeOf<LifecycleState>();
expectTypeOf(pulse.state).toExtend<ObservableValue<ExecutionContext>>();

const adapter = oneSignal({ sdk, platform: "ios" });

export const chime = new Chime({ schema, adapter, execution: pulse.state });

// @ts-expect-error The option is the state of a Pulse and not the Pulse.
new Chime({ schema, adapter, execution: pulse });

// @ts-expect-error React Native's AppState says nothing in this shape, so it goes through a Pulse.
new Chime({ schema, adapter, execution: AppState });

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
