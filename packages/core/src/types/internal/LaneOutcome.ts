import type { ChimeError } from "src/utils/ChimeError";
import type { NativeResult } from "src/types/NativeResult";

export type LaneOutcome<TValue> =
  | NativeResult<TValue>
  | { status: "unknown"; error: ChimeError }
  | { status: "refused"; error: ChimeError }
  | { status: "blocked" };
