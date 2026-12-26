import { appState, Chime } from "@priemskiyyy/chime";
import type { ExecutionContext, ObservableValue } from "@priemskiyyy/chime";
import { oneSignal } from "@priemskiyyy/chime-onesignal";
import { AppState } from "react-native";
import type { OneSignal } from "react-native-onesignal";
import { expectTypeOf } from "vitest";

import { schema } from "tests/types/schema";

declare const sdk: typeof OneSignal;

// React Native's own AppState is accepted as the injected SDK, without a cast.
export const execution = appState({ sdk: AppState });

expectTypeOf(execution).toEqualTypeOf<ObservableValue<ExecutionContext>>();

export const chime = new Chime({
  schema,
  adapter: oneSignal({ sdk, platform: "ios" }),
  execution,
});

// @ts-expect-error The SDK is passed as `{ sdk }`, like every other adapter.
appState(AppState);

// @ts-expect-error An object that cannot subscribe is not an AppState.
appState({ sdk: { currentState: "active" } });
