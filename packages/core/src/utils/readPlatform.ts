import type { PlatformOS } from "src/types/PlatformOS";
import { ChimeError } from "src/utils/ChimeError";

/**
 * Narrows `Platform.OS` to the two platforms notifications run on, for adapter
 * authors. It throws `INVALID_CONFIGURATION` on any other value, naming the
 * adapter so the message says which factory was called on an unsupported
 * platform.
 *
 * @example
 * ```ts
 * export const expo = ({ platform }: { platform: PlatformOS }) => {
 *   const os = readPlatform(platform, "expo");
 *
 *   return os;
 * };
 * ```
 */
export const readPlatform = (
  platform: PlatformOS,
  adapter: string,
): "ios" | "android" => {
  if (platform === "ios" || platform === "android") {
    return platform;
  }

  throw new ChimeError({
    code: "INVALID_CONFIGURATION",
    operation: `${adapter}.platform`,
    message: `${adapter} supports iOS and Android, not ${platform}. Use the mock from "@priemskiyyy/chime/mock" on this platform.`,
  });
};
