import { appState } from "@priemskiyyy/chime";
import { expo } from "@priemskiyyy/chime-expo";
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";

import { createLab } from "src/lab/createLab";
import { createTimeline } from "src/lab/createTimeline";
import type { Lab } from "src/lab/types/Lab";

const { major, minor, patch } = Platform.constants.reactNativeVersion;

/**
 * A device runs the real adapter over `expo-notifications`; the platform file,
 * not a runtime check, picks it. Local display, scheduling and presses work in
 * a development build. A push token needs a physical device and the provider's
 * credentials, and without them registering fails, which the app shows.
 */
export const startLab = (): Lab =>
  createLab({
    adapter: expo({
      sdk: Notifications,
      platform: Platform.OS,
      push: { service: "native" },
      android: {
        channel: { id: "relay", name: "Relay", importance: "high" },
      },
    }),
    execution: appState({ sdk: AppState }),
    device: null,
    timeline: createTimeline(),
    runtime: `${Platform.OS} ${Platform.Version}, React Native ${major}.${minor}.${patch}`,
  });
