export type PermissionNote = {
  tick: number;
  authorization: string;
  canAsk: string;
  settings: string;
  status: string;
  refreshing: boolean;
  error: string | null;
  checked: number | null;
};
