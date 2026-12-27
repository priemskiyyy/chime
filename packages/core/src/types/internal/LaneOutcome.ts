import type { NativeResult } from "src/types/NativeResult";
import type { ChimeError } from "src/utils/ChimeError";

export type LaneOutcome<TValue> =
  | NativeResult<TValue>
  | { status: "unknown"; error: ChimeError }
  | { status: "refused"; error: ChimeError }
  | { status: "blocked" };
