import type { Violation } from "src/world/types/Violation";

export const violate = (
  kind: string,
  step: number | null,
  message: string,
): Violation => ({ kind, step, message });
