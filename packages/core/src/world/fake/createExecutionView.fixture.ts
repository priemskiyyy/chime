import type { ExecutionContext } from "src/types/ExecutionContext";
import type { ObservableValue } from "src/types/ObservableValue";
import type { RecordChange } from "src/world/types/RecordChange";

export const createExecutionView = ({ record }: { record: RecordChange }) => {
  let execution: ExecutionContext = Object.freeze({
    phase: "foreground",
    interaction: "available",
  });

  const listeners = new Set<() => void>();

  const view: ObservableValue<ExecutionContext> = {
    get: () => execution,
    subscribe: (listener) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  };

  const set = (value: ExecutionContext) => {
    execution = Object.freeze({ ...value });
    record(
      "execution",
      "script",
      `${execution.phase}/${execution.interaction}`,
    );

    for (const listener of [...listeners]) {
      listener();
    }
  };

  return {
    view,
    get: () => execution,
    set,
    listeners: () => listeners.size,
  };
};
