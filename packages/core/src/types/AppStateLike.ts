/**
 * The part of React Native's `AppState` that `appState` reads, so the SDK is
 * injected and Chime imports nothing from it. `currentState` is any string;
 * `active`, `inactive` and `background` are the ones it understands.
 *
 * @example
 * ```ts
 * import { AppState } from "react-native";
 *
 * const sdk: AppStateLike = AppState;
 * ```
 */
export type AppStateLike = {
  currentState: string;
  addEventListener: (
    type: "change",
    listener: (state: string) => void,
  ) => { remove: () => void };
};
