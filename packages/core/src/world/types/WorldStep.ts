import type { ExecutionContext } from "src/types/ExecutionContext";
import type { Authorization } from "src/world/types/Authorization";
import type { CallKind } from "src/world/types/CallKind";
import type { CallMode } from "src/world/types/CallMode";

export type WorldStep =
  | { kind: "permission"; value: Authorization }
  | { kind: "answer"; value: "authorized" | "denied" }
  | { kind: "token"; value: string; notify: boolean }
  | { kind: "badge-world"; value: number }
  | {
      kind: "execution";
      phase: ExecutionContext["phase"];
      interaction: ExecutionContext["interaction"];
    }
  | { kind: "clock"; advance: number }
  | { kind: "mode"; target: CallKind; mode: CallMode }
  | {
      kind: "release";
      target: CallKind | "all";
      order: "first" | "last" | "all";
    }
  | { kind: "start" }
  | { kind: "dispose" }
  | { kind: "permissions.request" }
  | { kind: "permissions.refresh" }
  | { kind: "permissions.get" }
  | { kind: "push.register" }
  | { kind: "push.refresh" }
  | { kind: "display" }
  | { kind: "schedule"; delay: number }
  | { kind: "dismiss"; target: number }
  | { kind: "cancel"; target: number }
  | { kind: "badge.set"; value: number }
  | { kind: "badge.refresh" }
  | { kind: "abort" }
  | { kind: "consume"; ready: boolean; scope: string | null }
  | { kind: "consumer"; ready: boolean; scope: string | null }
  | { kind: "consumer.dispose" }
  | { kind: "retry" }
  | { kind: "discard" }
  | { kind: "launch" }
  | { kind: "sign-out" }
  | { kind: "second" }
  | { kind: "inside"; act: WorldStep }
  | { kind: "late-press" }
  | { kind: "press" }
  | { kind: "act" }
  | { kind: "duplicate" }
  | { kind: "receive" }
  | { kind: "register-background"; present: boolean }
  | { kind: "background" }
  | { kind: "fire" };
