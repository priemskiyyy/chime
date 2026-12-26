import type { NativeObservation } from "src/types/NativeObservation";

export const isControlled = (presentation: NativeObservation["presentation"]) =>
  presentation !== "provider-managed-uncontrolled" &&
  presentation !== "unknown";
