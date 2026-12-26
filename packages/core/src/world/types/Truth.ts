import type { Authorization } from "src/world/types/Authorization";

export type Truth = {
  permission: Authorization;
  token: string;
  badge: number;
};
