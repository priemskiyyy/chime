import { expect, test } from "vitest";

import type { PlatformOS } from "src/types/PlatformOS";
import { ChimeError } from "src/utils/ChimeError";
import { readPlatform } from "src/utils/readPlatform";

const catchError = (run: () => string) => {
  try {
    run();
  } catch (error) {
    if (error instanceof ChimeError) {
      return error;
    }

    throw error;
  }

  return undefined;
};

test("ios and android pass through", () => {
  expect(readPlatform("ios", "expo")).toBe("ios");
  expect(readPlatform("android", "expo")).toBe("android");
});

test("any other platform throws a configuration error that names the adapter and the platform", () => {
  const platforms: PlatformOS[] = ["web", "windows", "macos"];

  for (const platform of platforms) {
    const thrown = catchError(() => readPlatform(platform, "notifee"));

    expect(thrown).toMatchObject({
      code: "INVALID_CONFIGURATION",
      operation: "notifee.platform",
    });
    expect(thrown?.message).toContain(`not ${platform}`);
  }
});
