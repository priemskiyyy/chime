import { createWard, settle } from "hidden/createWard";
import { expect, test } from "vitest";

test("a tap while nobody is signed in opens for the next one", async () => {
  const ward = await createWard({ person: null });

  await ward.tap("1");

  expect(ward.opened).toEqual([]);

  await ward.signIn("bob");

  expect(ward.opened).toEqual(["bob 1"]);
});

test("a tap of the last person that still waited does not open for the next one", async () => {
  const ward = await createWard({ isMounted: false });

  await ward.tap("1");
  await ward.signOut();
  await ward.signIn("bob");
  ward.mount();
  await settle();
  await ward.tap("2");

  expect(ward.opened).toEqual(["bob 2"]);
});

test("a tap of the last person whose conversation did not load does not open for the next one", async () => {
  const ward = await createWard();

  ward.server.isDown = true;
  await ward.tap("1");
  await ward.signOut();
  ward.server.isDown = false;
  await ward.signIn("bob");
  await ward.notifications.retryFailed();
  await settle();

  expect(ward.opened).toEqual([]);
});

test("a tap for somebody else does not open, and the next one does", async () => {
  const ward = await createWard();

  await ward.tap("1", "bob");
  await ward.tap("2", "ann");

  expect(ward.opened).toEqual(["ann 2"]);
});

test("a tap for one person does not open for another who signs in first", async () => {
  const ward = await createWard({ person: null });

  await ward.tap("1", "ann");
  await ward.signIn("bob");

  expect(ward.opened).toEqual([]);
});

test("a conversation that loads while the person signs out opens for nobody", async () => {
  const ward = await createWard();

  ward.server.isSlow = true;
  await ward.tap("1");
  await ward.signOut();
  ward.loading[0]?.finish();
  await settle();
  ward.server.isSlow = false;
  await ward.signIn("bob");
  await ward.notifications.retryFailed();
  await settle();

  expect(ward.loading).toHaveLength(1);
  expect(ward.opened).toEqual([]);
});

test("a person who takes over without a sign-out between does not get the tap either", async () => {
  const ward = await createWard({ isMounted: false });

  await ward.tap("1");
  await ward.signIn("bob");
  ward.mount();
  await settle();
  await ward.tap("2");

  expect(ward.opened).toEqual(["bob 2"]);
});
