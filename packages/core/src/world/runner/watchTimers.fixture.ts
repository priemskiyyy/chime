import { vi } from "vitest";

import type { TimerMode } from "src/world/types/TimerMode";
import type { TimerWatch } from "src/world/types/TimerWatch";

export const watchTimers = (mode: TimerMode): TimerWatch => {
  if (mode === "fake") {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    return {
      left: () => vi.getTimerCount(),
      stop: () => {
        vi.useRealTimers();
      },
    };
  }

  const created = vi.spyOn(globalThis, "setTimeout");
  const cleared = vi.spyOn(globalThis, "clearTimeout");

  return {
    left: () => {
      const gone = new Set(cleared.mock.calls.map(([handle]) => handle));

      return created.mock.results.filter(
        (result) => result.type === "return" && !gone.has(result.value),
      ).length;
    },
    stop: () => {
      created.mockRestore();
      cleared.mockRestore();
    },
  };
};
