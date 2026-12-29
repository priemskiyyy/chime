import { settle } from "src/world/script/settle.fixture";
import type { ScriptEntry } from "src/world/types/ScriptEntry";

const start = settle({ kind: "start" });

export const SCENARIO_PREFIXES: ScriptEntry[][] = [
  [],
  [start],
  [start],
  [start],
  [
    start,
    settle({ kind: "consume", ready: true, scope: null }),
    settle({ kind: "mode", target: "handler", mode: "hold" }),
    settle({ kind: "press" }),
  ],
  [
    start,
    settle({ kind: "mode", target: "permission-read", mode: "hold" }),
    settle({ kind: "display" }),
  ],
  [
    start,
    settle({ kind: "mode", target: "badge-set", mode: "hold" }),
    settle({ kind: "badge.set", value: 1 }),
    settle({ kind: "clock", advance: 11_000 }),
  ],
  [
    start,
    settle({ kind: "mode", target: "badge-set", mode: "hold" }),
    settle({ kind: "mode", target: "badge-read", mode: "hold" }),
    settle({ kind: "badge.set", value: 1 }),
    settle({ kind: "clock", advance: 5_000 }),
    settle({ kind: "badge.refresh" }),
    settle({ kind: "clock", advance: 5_000 }),
  ],
  [
    start,
    settle({
      kind: "execution",
      phase: "foreground",
      interaction: "unavailable",
    }),
  ],
];
