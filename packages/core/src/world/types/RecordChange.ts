import type { Change } from "src/world/types/Change";

export type RecordChange = (
  what: Change["what"],
  cause: Change["cause"],
  value: string | number,
) => void;
