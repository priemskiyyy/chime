import type { CallKind } from "src/world/types/CallKind";
import type { SdkCall } from "src/world/types/SdkCall";

export type PerformCall = <TValue>(
  call: SdkCall,
  kind: CallKind | null,
  when: "invoke" | "release",
  run: () => Promise<TValue>,
) => Promise<TValue>;
