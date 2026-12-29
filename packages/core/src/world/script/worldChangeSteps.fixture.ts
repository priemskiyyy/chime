import fc from "fast-check";
import type { ExecutionContext } from "src/types/ExecutionContext";
import { CALL_KINDS } from "src/world/fake/callKinds.fixture";
import { BADGE_COUNT } from "src/world/script/badgeCount.fixture";
import type { Authorization } from "src/world/types/Authorization";
import type { CallKind } from "src/world/types/CallKind";
import type { WorldStep } from "src/world/types/WorldStep";

const authorization: fc.Arbitrary<Authorization> = fc.constantFrom(
  "authorized",
  "denied",
  "not-determined",
  "provisional",
);

const kind: fc.Arbitrary<CallKind> = fc.constantFrom(...CALL_KINDS);

const hot: fc.Arbitrary<CallKind> = fc.constantFrom(
  "permission-read",
  "permission-read",
  "permission-read",
  "permission-read",
  "permission-request",
  "permission-request",
  "display",
  "display",
  "display",
  "push",
  "push",
  "badge-read",
  "badge-set",
  "schedule",
  "ready",
  "handler",
  "handler",
);

export const WORLD_CHANGE_STEPS: fc.WeightedArbitrary<WorldStep>[] = [
  {
    weight: 8,
    arbitrary: authorization.map((value): WorldStep => ({
      kind: "permission",
      value,
    })),
  },
  {
    weight: 2,
    arbitrary: fc
      .constantFrom("authorized", "denied")
      .map((value): WorldStep => ({ kind: "answer", value })),
  },
  {
    weight: 3,
    arbitrary: fc
      .tuple(fc.constantFrom("token-1", "token-2", "token-3"), fc.boolean())
      .map(([value, notify]): WorldStep => ({ kind: "token", value, notify })),
  },
  {
    weight: 2,
    arbitrary: BADGE_COUNT.map((value): WorldStep => ({
      kind: "badge-world",
      value,
    })),
  },
  {
    weight: 3,
    arbitrary: fc
      .constantFrom<ExecutionContext>(
        { phase: "foreground", interaction: "available" },
        { phase: "foreground", interaction: "available" },
        { phase: "foreground", interaction: "unavailable" },
        { phase: "foreground", interaction: "unknown" },
        { phase: "background", interaction: "unavailable" },
        { phase: "unknown", interaction: "unknown" },
      )
      .map((execution): WorldStep => ({ kind: "execution", ...execution })),
  },
  {
    weight: 3,
    arbitrary: fc
      .constantFrom(1, 1_000, 1_000, 3_000, 5_000, 11_000, 30_001, 86_400_000)
      .map((advance): WorldStep => ({ kind: "clock", advance })),
  },
  {
    weight: 6,
    arbitrary: fc
      .tuple(hot, fc.constantFrom("ok", "ok", "reject", "hold", "hold", "hold"))
      .map(([target, mode]): WorldStep => ({ kind: "mode", target, mode })),
  },
  {
    weight: 3,
    arbitrary: fc
      .constantFrom("reject", "hold", "hold")
      .map((mode): WorldStep => ({ kind: "mode", target: "ready", mode })),
  },
  {
    weight: 6,
    arbitrary: fc
      .tuple(
        fc.oneof(kind, fc.constant("all")),
        fc.constantFrom("first", "last", "all"),
      )
      .map(([target, order]): WorldStep => ({
        kind: "release",
        target,
        order,
      })),
  },
];
