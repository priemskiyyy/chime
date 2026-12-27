import { createWard, settle } from "hidden/createWard";
import { expect, test } from "vitest";

test("a tap opens its conversation after it has loaded", async () => {
  const ward = await createWard();

  ward.server.isSlow = true;
  await ward.tap("1");

  expect(ward.opened).toEqual([]);

  ward.loading[0]?.finish();
  await settle();

  expect(ward.opened).toEqual(["ann 1"]);
});

test("a tap before the screens are mounted waits for them", async () => {
  const ward = await createWard({ isMounted: false });

  await ward.tap("1");

  expect(ward.opened).toEqual([]);

  ward.mount();
  await settle();

  expect(ward.opened).toEqual(["ann 1"]);
});

test("taps open in their order", async () => {
  const ward = await createWard();

  ward.server.isSlow = true;
  await ward.tap("1");
  await ward.tap("2");
  ward.loading.at(-1)?.finish();
  await settle();
  ward.loading.at(-1)?.finish();
  await settle();

  expect(ward.opened).toEqual(["ann 1", "ann 2"]);
});

test("a tap whose conversation did not load is tried again", async () => {
  const ward = await createWard();

  ward.server.isDown = true;
  await ward.tap("1");
  ward.server.isDown = false;
  await ward.notifications.retryFailed();
  await settle();

  expect(ward.opened).toEqual(["ann 1"]);
});
