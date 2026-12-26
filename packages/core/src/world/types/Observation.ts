export type Observation = {
  tick: number;
  step: number;
  clock: number;
  permission: {
    authorization: string;
    canAsk: string;
    status: string;
    refreshing: boolean;
  };
  push: { tokens: string[]; status: string };
  badge: {
    value: number | null;
    status: string;
    checked: number | null;
    error: string | null;
  };
  interactions: {
    id: string;
    delivery: number | null;
    state: string;
    attempts: number;
  }[];
  outstanding: { permission: number; push: number; badge: number };
};
