import { createWard, settle } from "hidden/createWard";
import { expect, test } from "vitest";

const rotate = (value: string) => ({
  endpoints: [{ provider: "mock", kind: "mock-token", value }],
  freshness: "current",
  subscription: "not-applicable",
});

test("nothing asks before the phone is turned on, and then its token is bound to the person", async () => {
  const ward = await createWard();

  expect(ward.mock.calls.permission).toBe(0);
  expect(ward.mock.calls.registration).toBe(0);

  await ward.notifications.turnOn();
  await settle();

  expect(ward.mock.calls.permission).toBe(1);
  expect(ward.bound).toEqual(["ann test-token"]);
});

test("a phone whose person says no is not registered", async () => {
  const ward = await createWard();

  ward.mock.permission.set("not-determined");
  ward.mock.permission.answer("denied");
  await ward.notifications.turnOn();
  await settle();

  expect(ward.mock.calls.permission).toBe(1);
  expect(ward.mock.calls.registration).toBe(0);
  expect(ward.bound).toEqual([]);
});

test("a token that changes is bound as well", async () => {
  const ward = await createWard();

  await ward.notifications.turnOn();
  ward.mock.rotate(rotate("next-token"));
  await settle();

  expect(ward.bound).toEqual(["ann test-token", "ann next-token"]);
});

test("nothing happens after the end", async () => {
  const ward = await createWard({ isMounted: false });

  await ward.tap("1");
  ward.notifications.dispose();
  ward.mount();
  await ward.signIn("bob");

  expect(ward.opened).toEqual([]);
  expect(ward.mock.calls.dispose).toBe(1);
  expect(ward.listeners()).toBe(0);
});
