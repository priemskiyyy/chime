import type { ObservableValue } from "@priemskiyyy/chime";
import { useSyncExternalStore } from "react";

export const useObservableValue = <TValue>(
  value: ObservableValue<TValue>,
  getServerSnapshot: () => TValue,
) => useSyncExternalStore(value.subscribe, value.get, getServerSnapshot);
