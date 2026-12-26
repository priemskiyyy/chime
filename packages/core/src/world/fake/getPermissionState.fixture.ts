import type { PermissionState } from "src/types/PermissionState";
import type { Authorization } from "src/world/types/Authorization";

export const getPermissionState = (
  authorization: Authorization,
): PermissionState => {
  const setting =
    authorization === "authorized" || authorization === "provisional"
      ? "enabled"
      : "disabled";

  return {
    authorization,
    canAsk: authorization === "not-determined" ? "yes" : "no",
    settings: { alert: setting, sound: setting, badge: setting },
  };
};
