import type { PermissionState } from "@priemskiyyy/chime";
import type { NotificationPermissionsStatus } from "expo-notifications";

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

// Only iOS says more than Expo's own three words.
const getAuthorization = (
  state: NotificationPermissionsStatus,
): PermissionState["authorization"] => {
  if (state.ios !== undefined) {
    return authorization[state.ios.status] ?? "unknown";
  }

  if (state.status === "granted") {
    return "authorized";
  }

  if (state.status === "denied") {
    return "denied";
  }

  return "not-determined";
};

export const getPermission = (
  state: NotificationPermissionsStatus,
): PermissionState => {
  const status = getAuthorization(state);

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
