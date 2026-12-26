import { expect, test } from "vitest";

import { getRegistration } from "src/utils/getRegistration";

test("a token is one FCM endpoint that is current and has no provider opt-in", () => {
  expect(getRegistration("fcm-token")).toEqual({
    endpoints: [
      { provider: "firebase", kind: "fcm-token", value: "fcm-token" },
    ],
    freshness: "current",
    subscription: "not-applicable",
  });
});

test("an empty token is no endpoint", () => {
  expect(getRegistration("").endpoints).toEqual([]);
});
