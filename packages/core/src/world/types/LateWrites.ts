import type { SdkCall } from "src/world/types/SdkCall";

export type LateWrites = {
  settled: SdkCall[];
  racing: SdkCall[];
};
