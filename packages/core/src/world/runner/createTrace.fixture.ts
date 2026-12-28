import type { TimerMode } from "src/world/types/TimerMode";
import type { Trace } from "src/world/types/Trace";
import type { World } from "src/world/types/World";

export const createTrace = ({
  world,
  mode,
  unhandled,
}: {
  world: World;
  mode: TimerMode;
  unhandled: string[];
}): Trace => ({
  timers: mode,
  calls: world.calls,
  changes: world.changes,
  commands: [],
  observations: [],
  notes: [],
  deliveries: [],
  handlerCalls: [],
  background: [],
  received: [],
  stuck: [],
  retried: new Map<number, number>(),
  discarded: new Set(),
  fences: [],
  leavings: [],
  doubts: [],
  seconds: [],
  callbacks: 0,
  reactions: [],
  unread: null,
  disposal: null,
  finale: null,
  leaks: { timers: null, executionListeners: 0, unhandled },
  consumes: [],
});
