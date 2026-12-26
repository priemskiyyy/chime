import type { PlatformOS } from "@priemskiyyy/chime";

import type { NotifeeLike } from "src/types/NotifeeLike";

/**
 * Options for `notifee()`: the Notifee module the application already
 * initialized, React Native's `Platform.OS` and the default Android channel,
 * which the adapter creates when the runtime starts. The `android` options are
 * accepted on every platform and used only on Android, where leaving out the
 * channel throws `INVALID_CONFIGURATION`. Any platform other than `ios` or
 * `android` throws too. The adapter never configures Notifee itself.
 *
 * `android.channel.importance` is `"low"`, `"default"` (when left out) or
 * `"high"`. Only a `"high"` channel shows a heads-up banner, and Android does
 * not let an application raise the importance of a channel that exists, so a
 * messaging application chooses `"high"` before its first release. It is
 * ignored on iOS.
 *
 * @example
 * ```ts
 * import { Platform } from "react-native";
 *
 * notifee({
 *   sdk: notifeeSdk,
 *   platform: Platform.OS,
 *   android: {
 *     channel: { id: "messages", name: "Messages", importance: "high" },
 *   },
 * });
 * ```
 */
export type NotifeeAdapterOptions<TSdk extends NotifeeLike> = {
  sdk: TSdk;
  platform: PlatformOS;
  android?: {
    channel: {
      id: string;
      name: string;
      importance?: "low" | "default" | "high";
    };
  };
};
