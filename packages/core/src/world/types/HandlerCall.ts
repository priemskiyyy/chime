import type { ExecutionContext } from "src/types/ExecutionContext";

export type HandlerCall = {
  tick: number;
  clock: number;
  delivery: number;
  interaction: { id: string };
  ready: boolean;
  registered: boolean;
  execution: ExecutionContext;
  disposed: boolean;
  ended: { tick: number; aborted: boolean } | null;
};
