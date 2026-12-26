import type { PlatformOS } from "@priemskiyyy/chime";
import type { OneSignalLike } from "src/types/OneSignalLike";

/**
 * Options for `oneSignal()`: the `OneSignal` export the application already
 * initialized, and React Native's `Platform.OS`. The adapter never initializes
 * the SDK. A platform other than `ios` or `android` throws
 * `INVALID_CONFIGURATION` at construction.
 *
 * @example
 * ```ts
 * import { Platform } from "react-native";
 * import { OneSignal } from "react-native-onesignal";
 *
 * const options: OneSignalAdapterOptions<typeof OneSignal> = {
 *   sdk: OneSignal,
 *   platform: Platform.OS,
 * };
 * ```
 */
export type OneSignalAdapterOptions<TSdk extends OneSignalLike> = {
  sdk: TSdk;
  platform: PlatformOS;
};
