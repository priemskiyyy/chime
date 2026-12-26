import type { PermissionSnapshot } from "@priemskiyyy/chime";
import { expect, test } from "vitest";

import { describePermission } from "src/formatting/describePermission";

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

test("a denial the system can still ask about says so and points at the Ask button", () => {
  expect(describePermission(read("denied", "yes")).label).toBe("Denied");
  expect(describePermission(read("denied", "yes")).detail).toContain(
    "Press Ask for permission",
  );
  expect(describePermission(read("denied", "unknown")).detail).toContain(
    "Press Ask for permission",
  );
});

test("only a denial the system will not ask about again says it will not ask again", () => {
  expect(describePermission(read("denied", "no")).detail).toBe(
    "The OS will not ask again. Only the person can change this, in the system settings.",
  );
  expect(describePermission(read("denied", "yes")).detail).not.toContain(
    "will not ask again",
  );
});

test("an authorization that is not a denial reads the same whatever canAsk says", () => {
  expect(describePermission(read("not-determined", "yes")).label).toBe(
    "Not asked",
  );
  expect(describePermission(read("authorized", "no")).label).toBe("Allowed");
});
