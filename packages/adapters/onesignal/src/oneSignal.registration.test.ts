import { Chime } from "@priemskiyyy/chime";
import type { PushSubscriptionState } from "react-native-onesignal";
import { fakeOneSignal } from "src/fakeOneSignal.fixture";
import { oneSignal } from "src/oneSignal";
import { expect, test } from "vitest";
import { z } from "zod";

const create = () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: { message: z.string() },
  });

  return { fake, client };
};

test("subscription rotation replaces the endpoints and the opt-in state", async () => {
  const { fake, client } = create();

  await client.start();
  fake.change({
    previous: { id: "old", token: "old-token", optedIn: false },
    current: { id: "new", token: "new-token", optedIn: true },
  });

  expect(client.push.get()).toMatchObject({
    subscription: "opted-in",
    endpoints: [{ value: "new" }, { value: "new-token" }],
  });
  client.dispose();
});

test("an empty subscription id and token yield no endpoints", async () => {
  const { fake, client } = create();

  await client.start();
  fake.sdk.User.pushSubscription.getIdAsync.mockResolvedValue("");
  fake.sdk.User.pushSubscription.getTokenAsync.mockResolvedValue("");

  expect((await client.push.refresh()).endpoints).toEqual([]);
  client.dispose();
});

test("native nulls and missing fields drop only the endpoint they would have been", async () => {
  const { fake, client } = create();

  await client.start();
  fake.sdk.User.pushSubscription.getTokenAsync.mockResolvedValue(null);

  expect((await client.push.refresh()).endpoints).toEqual([
    { provider: "onesignal", kind: "subscription-id", value: "subscription" },
  ]);

  fake.change({
    previous: { id: "subscription", optedIn: true },
    current: { token: "rotated", optedIn: true },
  });

  expect(client.push.get().endpoints).toEqual([
    { provider: "onesignal", kind: "native-token", value: "rotated" },
  ]);
  client.dispose();
});

test("the iOS bridge reports an empty ID or token as null, which leaves no endpoint", async () => {
  const { fake, client } = create();
  const current: PushSubscriptionState = { optedIn: true };

  await client.start();
  fake.nullify(current, "id");
  fake.nullify(current, "token");
  fake.change({
    previous: { id: "id", token: "token", optedIn: true },
    current,
  });

  expect(client.push.get()).toMatchObject({
    subscription: "opted-in",
    endpoints: [],
  });
  client.dispose();
});

test("opted in without an address reports the opt-in and invents no endpoint", async () => {
  const { fake, client } = create();

  await client.start();
  fake.sdk.User.pushSubscription.getIdAsync.mockResolvedValue(null);
  fake.sdk.User.pushSubscription.getTokenAsync.mockResolvedValue(null);
  fake.sdk.User.pushSubscription.getOptedInAsync.mockResolvedValue(true);

  expect(await client.push.register()).toMatchObject({
    status: "ready",
    subscription: "opted-in",
    endpoints: [],
  });
  client.dispose();
});

test("opted out with an address keeps the address, since opting out is not unregistering", async () => {
  const { fake, client } = create();

  await client.start();
  fake.change({
    previous: { id: "id", token: "token", optedIn: true },
    current: { id: "id", token: "token", optedIn: false },
  });

  expect(client.push.get()).toMatchObject({
    subscription: "opted-out",
    endpoints: [{ value: "id" }, { value: "token" }],
  });
  client.dispose();
});

test("a rotation that arrives while a read is in flight wins over the older read", async () => {
  const { fake, client } = create();
  const token = fake.defer<string | null>();

  await client.start();
  fake.sdk.User.pushSubscription.getTokenAsync.mockReturnValue(token.promise);

  const read = client.push.register();

  fake.change({
    previous: { id: "subscription", token: "native-token", optedIn: false },
    current: { id: "subscription", token: "rotated", optedIn: true },
  });
  token.resolve("native-token");
  await read;

  expect(client.push.get()).toMatchObject({
    subscription: "opted-in",
    endpoints: [{ value: "subscription" }, { value: "rotated" }],
  });
  client.dispose();
});

test("register and refresh both read the id, token and opt-in state, and neither opts in", async () => {
  const { fake, client } = create();

  await client.start();
  await client.push.register();
  await client.push.refresh();

  const { pushSubscription } = fake.sdk.User;

  expect(pushSubscription.getIdAsync).toHaveBeenCalledTimes(2);
  expect(pushSubscription.getTokenAsync).toHaveBeenCalledTimes(2);
  expect(pushSubscription.getOptedInAsync).toHaveBeenCalledTimes(2);
  client.dispose();
});

test("a rotation after disposal changes nothing", async () => {
  const { fake, client } = create();

  await client.start();
  client.dispose();
  fake.change({
    previous: { id: "old", optedIn: false },
    current: { id: "late", token: "late-token", optedIn: true },
  });

  expect(client.push.get().endpoints).toEqual([]);
});
