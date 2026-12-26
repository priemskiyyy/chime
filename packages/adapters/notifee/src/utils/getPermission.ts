import type { NotificationSettings } from "@notifee/react-native";
import type { PermissionState } from "@priemskiyyy/chime";

const authorization = {
  [-1]: "not-determined",
  0: "denied",
  1: "authorized",
  2: "provisional",
} satisfies Record<number, PermissionState["authorization"]>;

// iOS asks once, so an answer is final; the SDK does not say whether provisional can be asked again, and Android reports only denied or authorized.
const canAsk = {
  ios: { [-1]: "yes", 0: "no", 1: "no", 2: "unknown" },
  android: { [-1]: "yes", 0: "unknown", 1: "unknown", 2: "unknown" },
} satisfies Record<
  "ios" | "android",
  Record<number, PermissionState["canAsk"]>
>;

const setting = {
  [-1]: "unsupported",
  0: "disabled",
  1: "enabled",
} satisfies Record<number, PermissionState["settings"]["alert"]>;

export const getPermission = (
  state: NotificationSettings,
  platform: "ios" | "android",
): PermissionState => ({
  authorization: authorization[state.authorizationStatus],
  canAsk: canAsk[platform][state.authorizationStatus],
  settings: {
    alert: platform === "ios" ? setting[state.ios.alert] : "unknown",
    badge: platform === "ios" ? setting[state.ios.badge] : "unsupported",
    sound: platform === "ios" ? setting[state.ios.sound] : "unknown",
  },
});
