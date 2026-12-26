import { vi } from "vitest";

import type { MockAdapter } from "src/types/MockAdapter";
import type { schema } from "src/world/schema.fixture";
import type { Authorization } from "src/world/types/Authorization";
import type { RecordChange } from "src/world/types/RecordChange";
import type { TimerMode } from "src/world/types/TimerMode";
import type { WorldTruth } from "src/world/types/WorldTruth";

export const createWorldChanges = ({
  mock,
  truth,
  record,
  timers,
  isDisposed,
  isPrompting,
}: {
  mock: MockAdapter<typeof schema>;
  truth: WorldTruth;
  record: RecordChange;
  timers: TimerMode;
  isDisposed: () => boolean;
  isPrompting: () => boolean;
}) => {
  const setPermission = (value: Authorization) => {
    if (isPrompting()) {
      return;
    }

    truth.permission = value;
    record("permission", "settings", value);
  };

  const setAnswer = (value: "authorized" | "denied") => {
    truth.answer = value;
  };

  // Only a token change the runtime is listening for is told to it; any other is visible to a later read alone.
  const setToken = (value: string, notify: boolean) => {
    truth.token = value;

    if (!notify) {
      record("token", "silent", value);

      return;
    }

    const live = mock.raw.sinks.length > 0;
    const listening = live && mock.calls.acquire > mock.calls.dispose;

    record("token", listening && !isDisposed() ? "notify" : "silent", value);

    if (!live) {
      return;
    }

    mock.rotate({
      endpoints: [{ provider: "mock", kind: "mock-token", value }],
      freshness: "current",
      subscription: "not-applicable",
    });
  };

  const setBadge = (value: number) => {
    truth.badge = value;
    record("badge", "silent", value);
  };

  const advance = (ms: number) => {
    truth.clock += ms;
    record("clock", "script", truth.clock);

    if (timers === "fake") {
      vi.advanceTimersByTime(ms);
    }
  };

  return { setPermission, setAnswer, setToken, setBadge, advance };
};
