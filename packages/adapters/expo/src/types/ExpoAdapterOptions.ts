import type { PlatformOS } from "@priemskiyyy/chime";
import type { NotificationBehavior } from "expo-notifications";
import type { ExpoLike } from "src/types/ExpoLike";
import type { ExpoTaskManagerLike } from "src/types/ExpoTaskManagerLike";

/**
 * Options for `expo()`: the `expo-notifications` module the application
 * already set up, `Platform.OS`, and how push tokens are obtained. One options
 * object builds the adapter on both platforms, because `android` is read on
 * Android and ignored on iOS. Any other platform throws
 * `INVALID_CONFIGURATION`. Define the background task in application
 * bootstrap, before mounting React.
 *
 * `android.channel.importance` is `"low"`, `"default"` (when left out) or
 * `"high"`. Only a `"high"` channel shows a heads-up banner, and Android does
 * not let an application raise the importance of a channel that exists, so a
 * messaging application chooses `"high"` before its first release. It is
 * ignored on iOS.
 *
 * @example
 * ```ts
 * import * as Notifications from "expo-notifications";
 * import { Platform } from "react-native";
 *
 * const options: ExpoAdapterOptions<typeof Notifications> = {
 *   sdk: Notifications,
 *   platform: Platform.OS,
 *   push: { service: "native" },
 *   android: {
 *     channel: { id: "relay", name: "Relay", importance: "high" },
 *   },
 * };
 * ```
 */
export type ExpoAdapterOptions<TSdk extends ExpoLike> = {
  sdk: TSdk;
  platform: PlatformOS;
  push: { service: "expo"; project: { id: string } } | { service: "native" };
  android?: {
    channel: {
      id: string;
      name: string;
      importance?: "low" | "default" | "high";
    };
  };
  foreground?: { delegate: NotificationBehavior };
  background?: {
    task: { id: string };
    manager: ExpoTaskManagerLike;
  };
};
