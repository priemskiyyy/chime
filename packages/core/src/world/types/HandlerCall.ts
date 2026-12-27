import type { ExecutionContext } from "src/types/ExecutionContext";

export type HandlerCall = {
  tick: number;
  clock: number;
  scope: string | null;
  delivery: number;
  interaction: { id: string };
  ready: boolean;
  registered: boolean;
  execution: ExecutionContext;
  disposed: boolean;
  hasThrown: boolean;
  aborted: { tick: number } | null;
  ended: { tick: number; aborted: boolean } | null;
};
