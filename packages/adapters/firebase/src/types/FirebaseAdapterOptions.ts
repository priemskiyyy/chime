import type { PlatformOS } from "@priemskiyyy/chime";
import type { FirebaseLike } from "src/types/FirebaseLike";

/**
 * Options for `firebase()`: the modular messaging exports, the `Messaging`
 * instance the application already initialized and React Native's
 * `Platform.OS`. The adapter never initializes Firebase, and any platform
 * other than `ios` or `android` throws `INVALID_CONFIGURATION`.
 *
 * @example
 * ```ts
 * import * as Messaging from "@react-native-firebase/messaging";
 * import { Platform } from "react-native";
 *
 * firebase({
 *   sdk: Messaging,
 *   messaging: Messaging.getMessaging(),
 *   platform: Platform.OS,
 * });
 * ```
 */
export type FirebaseAdapterOptions<
  TMessaging extends object,
  TSdk extends FirebaseLike<TMessaging>,
> = {
  sdk: TSdk;
  messaging: TMessaging;
  platform: PlatformOS;
};
