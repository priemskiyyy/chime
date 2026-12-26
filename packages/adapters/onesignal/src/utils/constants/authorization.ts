import type { PermissionState } from "@priemskiyyy/chime";

export const AUTHORIZATION = new Map<number, PermissionState["authorization"]>([
  [0, "not-determined"],
  [1, "denied"],
  [2, "authorized"],
  [3, "provisional"],
  [4, "ephemeral"],
]);
