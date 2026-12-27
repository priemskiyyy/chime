import { Chime } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import { fakeExpo, fakeExpoPermissions } from "src/fakeExpo.fixture";
import { expect, test } from "vitest";
import { z } from "zod";

test("a requested permission forwards the effective options", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "android",
      push: { service: "native" },
    }),
    schema: { message: z.string() },
  });

  await client.start();

  expect((await client.permissions.request({ provisional: true })).status).toBe(
    "ready",
  );
  expect(fake.sdk.requestPermissionsAsync).toHaveBeenCalledWith({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
      allowProvisional: true,
    },
  });
  client.dispose();
});

const read = async (permissions: ReturnType<typeof fakeExpoPermissions>) => {
  const fake = fakeExpo();

  fake.sdk.getPermissionsAsync.mockResolvedValue(permissions);

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: {},
  });

  await client.start();
  await client.permissions.refresh();

  const snapshot = client.permissions.get();

  client.dispose();

  return snapshot;
};

test.each([
  [0, "not-determined"],
  [1, "denied"],
  [2, "authorized"],
  [3, "provisional"],
  [4, "ephemeral"],
  [99, "unknown"],
])("iOS authorization status %i reads as %s", async (status, authorization) => {
  expect(await read(fakeExpoPermissions({ ios: { status } }))).toMatchObject({
    status: "ready",
    authorization,
  });
});

test("iOS settings keep their three states and Android reports them as unknown", async () => {
  expect(
    await read(
      fakeExpoPermissions({
        ios: {
          status: 2,
          allowsAlert: true,
          allowsBadge: false,
          allowsSound: null,
        },
      }),
    ),
  ).toMatchObject({
    settings: { alert: "enabled", badge: "disabled", sound: "unknown" },
  });
  expect(await read(fakeExpoPermissions())).toMatchObject({
    authorization: "authorized",
    canAsk: "no",
    settings: { alert: "unknown", badge: "unknown", sound: "unknown" },
  });
  expect(
    await read(fakeExpoPermissions({ status: "denied", granted: false })),
  ).toMatchObject({ authorization: "denied" });
  expect(
    await read(fakeExpoPermissions({ status: "undetermined", granted: false })),
  ).toMatchObject({ authorization: "not-determined" });
});

test.each([
  [0, true, "yes"],
  [0, false, "no"],
  [1, true, "yes"],
  [1, false, "no"],
  [2, true, "no"],
  [3, true, "unknown"],
  [4, true, "unknown"],
  [99, true, "yes"],
])(
  "iOS status %i with canAskAgain %s reads canAsk %s",
  async (status, canAskAgain, canAsk) => {
    expect(
      await read(fakeExpoPermissions({ canAskAgain, ios: { status } })),
    ).toMatchObject({ canAsk });
  },
);

test.each([
  ["granted", true, "no"],
  ["denied", true, "yes"],
  ["denied", false, "no"],
  ["undetermined", true, "yes"],
])(
  "Android status %s with canAskAgain %s reads canAsk %s",
  async (status, canAskAgain, canAsk) => {
    expect(
      await read(
        fakeExpoPermissions({
          status,
          granted: status === "granted",
          canAskAgain,
        }),
      ),
    ).toMatchObject({ canAsk });
  },
);
