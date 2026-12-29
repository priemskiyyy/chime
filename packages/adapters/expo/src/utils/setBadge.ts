import { ChimeError } from "@priemskiyyy/chime";
import type { NativeResult } from "@priemskiyyy/chime";
import type { ExpoLike } from "src/types/ExpoLike";
import { getPermission } from "src/utils/getPermission";

export const setBadge = async ({
  sdk,
  count,
}: {
  sdk: ExpoLike;
  count: number;
}): Promise<NativeResult<undefined>> => {
  if (await sdk.setBadgeCountAsync(count)) {
    return { status: "accepted", value: undefined };
  }

  // Expo answers false for every badge setting of iOS other than enabled.
  const permission = getPermission(await sdk.getPermissionsAsync());

  if (
    permission.settings.badge === "disabled" ||
    permission.authorization === "denied" ||
    permission.authorization === "not-determined"
  ) {
    return {
      status: "rejected",
      error: new ChimeError({
        code: "PERMISSION_REQUIRED",
        operation: "expo.badge",
      }),
    };
  }

  return {
    status: "rejected",
    error: new ChimeError({
      code: "UNSUPPORTED_OPERATION",
      operation: "expo.badge",
    }),
  };
};
