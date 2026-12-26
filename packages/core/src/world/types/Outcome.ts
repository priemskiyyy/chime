export type Outcome = {
  status: string;
  code: string | null;
  authorization: string | null;
  tokens: string[] | null;
  badge: number | null;
};
