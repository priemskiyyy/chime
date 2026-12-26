import type { NativeObservation } from "src/types/NativeObservation";

export const isOwnLocal = (event: NativeObservation) =>
  event.origin === "local" && event.ref !== null;
