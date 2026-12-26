import type { NotificationPermissionsStatus } from "expo-notifications";
import type { PermissionState } from "@priemskiyyy/chime";

const authorization: Record<number, PermissionState["authorization"]> = {
  0: "not-determined",
  1: "denied",
  2: "authorized",
  3: "provisional",
  4: "ephemeral",
};

const setting = (
  value: boolean | null | undefined,
): PermissionState["settings"]["alert"] => {
  if (value === null || value === undefined) {
    return "unknown";
  }

  if (value) {
    return "enabled";
  }

  return "disabled";
};

// iOS computes canAskAgain as "not denied", so an authorized or provisional state still reads true although no prompt can follow.
const getCanAsk = (
  authorization: PermissionState["authorization"],
  canAskAgain: boolean,
): PermissionState["canAsk"] => {
  if (authorization === "authorized") {
    return "no";
  }

  if (authorization === "provisional" || authorization === "ephemeral") {
    return "unknown";
  }

  if (canAskAgain) {
    return "yes";
  }

  return "no";
};

export const getPermission = (
  state: NotificationPermissionsStatus,
): PermissionState => {
  const status =
    state.ios === undefined
      ? state.status === "granted"
        ? "authorized"
        : state.status === "denied"
          ? "denied"
          : "not-determined"
      : (authorization[state.ios.status] ?? "unknown");

  return {
    authorization: status,
    canAsk: getCanAsk(status, state.canAskAgain),
    settings: {
      alert: setting(state.ios?.allowsAlert),
      badge: setting(state.ios?.allowsBadge),
      sound: setting(state.ios?.allowsSound),
    },
  };
};
