import { expect, test } from "vitest";
import type { PermissionState } from "@priemskiyyy/chime";

import { getPermission } from "src/utils/getPermission";

type Case = [
  -1 | 0 | 1 | 2 | 3,
  PermissionState["authorization"],
  PermissionState["canAsk"],
];

const UNKNOWN_SETTINGS = {
  alert: "unknown",
  sound: "unknown",
  badge: "unknown",
};

const IOS: Case[] = [
  [-1, "not-determined", "yes"],
  [0, "denied", "no"],
  [1, "authorized", "no"],
  [2, "provisional", "unknown"],
  [3, "ephemeral", "unknown"],
];

const ANDROID: Case[] = [
  [-1, "not-determined", "unknown"],
  [0, "denied", "unknown"],
  [1, "authorized", "unknown"],
  [2, "provisional", "unknown"],
  [3, "ephemeral", "unknown"],
];

test.each(IOS)(
  "iOS status %s is %s and asking is %s",
  (status, authorization, canAsk) => {
    expect(getPermission(status, "ios")).toEqual({
      authorization,
      canAsk,
      settings: UNKNOWN_SETTINGS,
    });
  },
);

test.each(ANDROID)(
  "Android status %s is %s and asking is %s, because Android cannot prompt through Firebase",
  (status, authorization, canAsk) => {
    expect(getPermission(status, "android")).toEqual({
      authorization,
      canAsk,
      settings: UNKNOWN_SETTINGS,
    });
  },
);
