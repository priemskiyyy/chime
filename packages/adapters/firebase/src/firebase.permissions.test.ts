import { expect, test } from "vitest";
import { Chime } from "@priemskiyyy/chime";

import { fakeFirebase } from "src/fakeFirebase.fixture";
import { firebase } from "src/firebase";

const start = async (platform: "ios" | "android") => {
  const fixture = fakeFirebase();

  const client = new Chime({
    adapter: firebase({ ...fixture, platform }),
    schema: {},
  });

  await client.start();
  await client.permissions.refresh();

  return { fixture, client };
};

test("Android never calls Firebase's iOS-only permission prompt", async () => {
  const fixture = fakeFirebase();

  const client = new Chime({
    adapter: firebase({ ...fixture, platform: "android" }),
    schema: {},
  });

  await client.start();

  expect((await client.permissions.request()).error?.code).toBe(
    "UNSUPPORTED_OPERATION",
  );
  expect(fixture.sdk.requestPermission).not.toHaveBeenCalled();
  client.dispose();
});

test("Android reads whether notifications are enabled and cannot say whether to ask", async () => {
  const { fixture, client } = await start("android");

  fixture.sdk.hasPermission.mockResolvedValueOnce(0);

  expect(await client.permissions.refresh()).toMatchObject({
    status: "ready",
    authorization: "denied",
    canAsk: "unknown",
  });

  fixture.sdk.hasPermission.mockResolvedValueOnce(1);

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "authorized",
    canAsk: "unknown",
  });
  expect(fixture.sdk.requestPermission).not.toHaveBeenCalled();
  client.dispose();
});

test("iOS reads without prompting and asks only while the permission is undetermined", async () => {
  const { fixture, client } = await start("ios");

  fixture.sdk.hasPermission.mockResolvedValueOnce(-1);

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "not-determined",
    canAsk: "yes",
  });

  fixture.sdk.hasPermission.mockResolvedValueOnce(0);

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "denied",
    canAsk: "no",
  });
  expect(fixture.sdk.requestPermission).not.toHaveBeenCalled();
  client.dispose();
});

test("iOS prompts with the effective options and maps the answer the SDK gives", async () => {
  const { fixture, client } = await start("ios");

  fixture.sdk.requestPermission.mockResolvedValueOnce(2);

  expect(await client.permissions.request({ provisional: true })).toMatchObject(
    {
      authorization: "provisional",
    },
  );
  expect(fixture.sdk.requestPermission).toHaveBeenLastCalledWith(
    fixture.messaging,
    { alert: true, badge: true, sound: true, provisional: true },
  );

  fixture.sdk.requestPermission.mockResolvedValueOnce(0);

  expect(
    await client.permissions.request({ alert: false, badge: false }),
  ).toMatchObject({ authorization: "denied", canAsk: "no" });
  expect(fixture.sdk.requestPermission).toHaveBeenLastCalledWith(
    fixture.messaging,
    { alert: false, badge: false, sound: true, provisional: false },
  );
  client.dispose();
});

test("a provisional authorization may still be upgraded by a prompt, so the adapter does not claim it cannot ask", async () => {
  const { fixture, client } = await start("ios");

  fixture.sdk.hasPermission.mockResolvedValueOnce(2);

  expect(await client.permissions.refresh()).toMatchObject({
    authorization: "provisional",
    canAsk: "unknown",
  });
  client.dispose();
});
