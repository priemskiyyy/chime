import { Chime, notification } from "@priemskiyyy/chime";
import { fakeOneSignal } from "src/fakeOneSignal.fixture";
import { oneSignal } from "src/oneSignal";
import { expect, test } from "vitest";
import { z } from "zod";

const create = () => {
  const fake = fakeOneSignal();

  const client = new Chime({
    adapter: oneSignal({ sdk: fake.sdk, platform: "ios" }),
    schema: {
      message: notification({
        schema: z.string(),
        actions: { open: { title: "Open", execution: "foreground" } },
      }),
    },
  });

  return { fake, client };
};

test("start adds exactly the foreground, click and subscription listeners, and nothing else", async () => {
  const { fake, client } = create();

  await client.start();

  expect(
    fake.sdk.Notifications.addEventListener.mock.calls.map(([name]) => name),
  ).toEqual(["foregroundWillDisplay", "click"]);
  expect(
    fake.sdk.User.pushSubscription.addEventListener.mock.calls.map(
      ([name]) => name,
    ),
  ).toEqual(["change"]);
  expect(fake.listeners()).toBe(3);
  client.dispose();
});

test("disposal removes every listener it added with the same handler identity", async () => {
  const { fake, client } = create();

  await client.start();
  client.dispose();

  const { Notifications, User } = fake.sdk;

  expect(Notifications.removeEventListener.mock.calls).toEqual(
    expect.arrayContaining(Notifications.addEventListener.mock.calls),
  );
  expect(Notifications.removeEventListener).toHaveBeenCalledTimes(
    Notifications.addEventListener.mock.calls.length,
  );
  expect(User.pushSubscription.removeEventListener.mock.calls).toEqual(
    User.pushSubscription.addEventListener.mock.calls,
  );
  expect(fake.listeners()).toBe(0);
});

test("disposing right after start, before readiness settles, leaves no listener behind", async () => {
  const { fake, client } = create();
  const started = client.start();

  client.dispose();

  expect(await started).toMatchObject({
    status: "failed",
    error: { code: "DISPOSED" },
  });
  expect(fake.listeners()).toBe(0);
});

test("disposal during the first listener install stops the install and removes what was added", async () => {
  const { fake, client } = create();

  fake.sdk.Notifications.addEventListener.mockImplementationOnce(() => {
    client.dispose();
  });
  await client.start();

  const { Notifications, User } = fake.sdk;

  expect(Notifications.addEventListener).toHaveBeenCalledTimes(1);
  expect(Notifications.removeEventListener.mock.calls).toEqual(
    Notifications.addEventListener.mock.calls,
  );
  expect(User.pushSubscription.addEventListener).not.toHaveBeenCalled();
});

test("disposal during the click install removes both listeners installed so far", async () => {
  const { fake, client } = create();
  let installs = 0;

  fake.sdk.Notifications.addEventListener.mockImplementation(() => {
    installs += 1;

    if (installs === 2) {
      client.dispose();
    }
  });
  await client.start();

  const { Notifications, User } = fake.sdk;

  expect(Notifications.addEventListener).toHaveBeenCalledTimes(2);
  expect(Notifications.removeEventListener.mock.calls).toEqual(
    expect.arrayContaining(Notifications.addEventListener.mock.calls),
  );
  expect(Notifications.removeEventListener).toHaveBeenCalledTimes(2);
  expect(User.pushSubscription.addEventListener).not.toHaveBeenCalled();
});

test("callbacks native still holds after disposal reach nothing", async () => {
  const { fake, client } = create();

  const seen: string[] = [];

  client.events.on("received", () => seen.push("received"));
  client.events.on("interaction", () => seen.push("interaction"));
  await client.start();
  client.dispose();

  const event = fake.foreground();

  fake.click({ actionId: "open" });
  fake.change({
    previous: { optedIn: false },
    current: { id: "late", optedIn: true },
  });

  expect(seen).toEqual([]);
  expect(event.preventDefault).not.toHaveBeenCalled();
  expect(fake.display).not.toHaveBeenCalled();
  expect(client.push.get().endpoints).toEqual([]);
});
