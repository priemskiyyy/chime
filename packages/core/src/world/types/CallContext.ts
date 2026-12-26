import type { PerformCall } from "src/world/types/PerformCall";
import type { RecordChange } from "src/world/types/RecordChange";
import type { SdkCall } from "src/world/types/SdkCall";
import type { SdkOp } from "src/world/types/SdkOp";
import type { WorldTruth } from "src/world/types/WorldTruth";

export type CallContext = {
  truth: WorldTruth;
  next: () => number;
  record: RecordChange;
  begin: (op: SdkOp) => SdkCall;
  perform: PerformCall;
};
