import type { PermissionState } from "@priemskiyyy/chime";

// The SDK does not say whether iOS prompts again from a provisional or ephemeral authorization.
const STATUS = {
  [-1]: { authorization: "not-determined", canAsk: "yes" },
  0: { authorization: "denied", canAsk: "no" },
  1: { authorization: "authorized", canAsk: "no" },
  2: { authorization: "provisional", canAsk: "unknown" },
  3: { authorization: "ephemeral", canAsk: "unknown" },
} satisfies Record<number, Pick<PermissionState, "authorization" | "canAsk">>;

export const getPermission = (
  status: -1 | 0 | 1 | 2 | 3,
  platform: "ios" | "android",
): PermissionState => ({
  authorization: STATUS[status].authorization,
  canAsk: platform === "ios" ? STATUS[status].canAsk : "unknown",
  settings: { alert: "unknown", sound: "unknown", badge: "unknown" },
});
