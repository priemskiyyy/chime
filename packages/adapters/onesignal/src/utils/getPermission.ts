import type { PermissionState } from "@priemskiyyy/chime";

export const getPermission = (
  authorization: PermissionState["authorization"],
  canAsk: boolean,
): PermissionState => ({
  authorization,
  canAsk: canAsk ? "yes" : "no",
  settings: { alert: "unknown", sound: "unknown", badge: "unknown" },
});
