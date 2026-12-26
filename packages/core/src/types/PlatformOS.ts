/**
 * The value of React Native's `Platform.OS`. Adapters take it as is, so one
 * call builds the adapter for both platforms. Only `ios` and `android` are
 * supported; any other value throws `INVALID_CONFIGURATION` at construction.
 *
 * @example
 * ```ts
 * import { Platform } from "react-native";
 *
 * const platform: PlatformOS = Platform.OS;
 * ```
 */
export type PlatformOS = "ios" | "android" | "windows" | "macos" | "web";
