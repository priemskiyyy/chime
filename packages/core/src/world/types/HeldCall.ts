import type { CallKind } from "src/world/types/CallKind";

export type HeldCall = { kind: CallKind; release: () => void };
