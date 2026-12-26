import type { PermissionSnapshot } from "@priemskiyyy/chime";
import { expect, test } from "vitest";

import { getPermissionAction } from "src/utils/getPermissionAction";

const read = (
  authorization: PermissionSnapshot["authorization"],
  canAsk: PermissionSnapshot["canAsk"],
): PermissionSnapshot => ({
  authorization,
  canAsk,
  settings: { alert: "unknown", sound: "unknown", badge: "unknown" },
  status: "ready",
  checked: { at: 0 },
  refreshing: false,
  error: null,
});

test("a denial the system will not ask about again sends the person to Settings on a real device", () => {
  expect(
    getPermissionAction({ permission: read("denied", "no"), simulated: false }),
  ).toBe("open-settings");
});

test("the same denial on the simulated phone, which has no Settings app, only explains", () => {
  expect(
    getPermissionAction({ permission: read("denied", "no"), simulated: true }),
  ).toBe("explain-settings");
});

const STILL_ASKABLE: [
  PermissionSnapshot["authorization"],
  PermissionSnapshot["canAsk"],
][] = [
  ["denied", "yes"],
  ["denied", "unknown"],
  ["not-determined", "yes"],
  ["not-determined", "unknown"],
  ["authorized", "no"],
  ["provisional", "unknown"],
  ["unknown", "unknown"],
];

test("every other state keeps the ask button, because the system may still ask or there is nothing to ask", () => {
  for (const simulated of [false, true]) {
    for (const [authorization, canAsk] of STILL_ASKABLE) {
      expect(
        getPermissionAction({
          permission: read(authorization, canAsk),
          simulated,
        }),
      ).toBe("ask");
    }
  }
});
