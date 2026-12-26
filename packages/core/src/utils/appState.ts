import type { AppStateLike } from "src/types/AppStateLike";
import type { ExecutionContext } from "src/types/ExecutionContext";
import type { ObservableValue } from "src/types/ObservableValue";
import { APP_STATE_VISIBILITY } from "src/utils/constants/appState";

/**
 * Turns React Native's `AppState` into an `execution` observable that pauses
 * the interaction queue while the app is inactive or in the background and
 * resumes it when the app is active again. Without it a registered, ready
 * consumer receives interactions whatever the app state. The snapshot is
 * frozen and the same object until the visibility changes. Nothing is read
 * or listened to until the Chime subscribes, and the listener is removed
 * when the last subscriber leaves.
 *
 * @example
 * ```ts
 * import { AppState } from "react-native";
 *
 * const chime = new Chime({
 *   adapter,
 *   schema,
 *   execution: appState({ sdk: AppState }),
 * });
 * ```
 */
export const appState = ({
  sdk,
}: {
  sdk: AppStateLike;
}): ObservableValue<ExecutionContext> => {
  const listeners = new Set<() => void>();
  let subscription: { remove: () => void } | null = null;
  let heard = "";
  let current: ExecutionContext | null = null;

  const get = (): ExecutionContext => {
    const visibility =
      APP_STATE_VISIBILITY.get(
        subscription === null ? sdk.currentState : heard,
      ) ?? "unknown";

    if (current === null || current.visibility !== visibility) {
      current = Object.freeze({ runtime: "application", visibility });
    }

    return current;
  };

  const subscribe = (listener: () => void) => {
    const entry = () => listener();

    listeners.add(entry);

    if (subscription === null) {
      heard = sdk.currentState;
      subscription = sdk.addEventListener("change", (state) => {
        const before = get();

        heard = state;

        if (get() === before) {
          return;
        }

        for (const notify of [...listeners]) {
          notify();
        }
      });
    }

    return () => {
      listeners.delete(entry);

      if (listeners.size > 0 || subscription === null) {
        return;
      }

      subscription.remove();
      subscription = null;
    };
  };

  return { get, subscribe };
};
