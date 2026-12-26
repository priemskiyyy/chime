import type { PermissionSnapshot } from "src/types/PermissionSnapshot";
import type { Outcome } from "src/world/types/Outcome";

export const getPermissionOutcome = (
  snapshot: PermissionSnapshot,
): Outcome => ({
  status: snapshot.status,
  code: snapshot.error?.code ?? null,
  authorization: snapshot.authorization,
  tokens: null,
  badge: null,
});
