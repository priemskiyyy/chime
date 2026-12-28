import type { Change } from "src/world/types/Change";
import type { Command } from "src/world/types/Command";
import type { Delivery } from "src/world/types/Delivery";
import type { HandlerCall } from "src/world/types/HandlerCall";
import type { Observation } from "src/world/types/Observation";
import type { PermissionNote } from "src/world/types/PermissionNote";
import type { SdkCall } from "src/world/types/SdkCall";
import type { TimerMode } from "src/world/types/TimerMode";
import type { Truth } from "src/world/types/Truth";

export type Trace = {
  timers: TimerMode;
  calls: SdkCall[];
  changes: Change[];
  commands: Command[];
  observations: Observation[];
  notes: PermissionNote[];
  deliveries: Delivery[];
  handlerCalls: HandlerCall[];
  background: { delivery: number; tick: number; disposed: boolean }[];
  received: { tick: number; delivery: number; origin: string }[];
  stuck: { step: number; command: number; op: string }[];
  retried: Map<number, number>;
  discarded: Set<number>;
  /** When the consumer left, turned not ready or changed its scope. */
  fences: { tick: number }[];
  /** When the application named somebody else or nobody, and the presses that the queue showed right before. */
  leavings: { tick: number; scope: string; queued: number[] }[];
  /** When the badge told that nobody knows what became of a write. */
  doubts: { tick: number }[];
  seconds: { tick: number; code: string | null }[];
  callbacks: number;
  /** From when to when the application did something inside of a callback. */
  reactions: { from: number; to: number }[];
  unread: { delivery: number } | null;
  disposal: { tick: number } | null;
  finale: {
    clock: number;
    pending: number;
    able: boolean;
    settled: {
      permission: string;
      token: string | null;
      badge: number | null;
      truth: Truth;
    };
  } | null;
  leaks: {
    timers: number | null;
    executionListeners: number;
    unhandled: string[];
  };
  consumes: {
    tick: number;
    code: string | null;
    live: boolean;
    disposed: boolean;
  }[];
};
