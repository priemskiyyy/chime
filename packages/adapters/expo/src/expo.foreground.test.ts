import { Chime } from "@priemskiyyy/chime";
import { expo } from "src/expo";
import { fakeExpo, fakeExpoNotification } from "src/fakeExpo.fixture";
import { PRESENT, SUPPRESS } from "src/utils/constants/native";
import { expect, test } from "vitest";
import { z } from "zod";

test("continues the original foreground event and never reschedules it", async () => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform: "ios",
      push: { service: "native" },
    }),
    schema: { message: z.string() },
    foreground: () => ({ action: "present" }),
  });

  await client.start();

  const handler = fake.sdk.setNotificationHandler.mock.calls[0]?.[0];

  expect(await handler?.handleNotification(fakeExpoNotification())).toEqual(
    PRESENT,
  );
  expect(fake.sdk.scheduleNotificationAsync).not.toHaveBeenCalled();
  client.dispose();

  expect(await handler?.handleNotification(fakeExpoNotification())).toEqual(
    SUPPRESS,
  );
  expect(fake.sdk.setNotificationHandler).toHaveBeenLastCalledWith(null);
});

const DELEGATE = {
  shouldShowBanner: true,
  shouldShowList: false,
  shouldPlaySound: true,
  shouldSetBadge: false,
};

const handle = async (
  decision: "present" | "suppress" | "delegate",
  delegate: boolean,
  unrecognized = false,
  platform: "ios" | "android" = "ios",
) => {
  const fake = fakeExpo();

  const client = new Chime({
    adapter: expo({
      sdk: fake.sdk,
      platform,
      push: { service: "native" },
      ...(delegate ? { foreground: { delegate: DELEGATE } } : {}),
    }),
    schema: { message: z.string() },
    foreground: () => ({ action: decision }),
  });

  await client.start();

  const remote = fakeExpoNotification();

  const incoming = unrecognized
    ? {
        ...remote,
        request: {
          ...remote.request,
          content: { ...remote.request.content, data: {} },
        },
      }
    : remote;

  const handler = fake.sdk.setNotificationHandler.mock.calls[0]?.[0];
  const behavior = await handler?.handleNotification(incoming);

  client.dispose();

  return behavior;
};

test("the foreground decision picks the native behavior", async () => {
  expect(await handle("present", false)).toEqual(PRESENT);
  expect(await handle("present", true)).toEqual(PRESENT);
  expect(await handle("suppress", true)).toEqual(SUPPRESS);
});

test("presenting on Android leaves the sound to the channel, because Expo silences a notification without one and Android shows no banner for a silent one", async () => {
  expect(await handle("present", false, false, "android")).toEqual({
    ...PRESENT,
    shouldPlaySound: true,
  });
  expect(await handle("suppress", false, false, "android")).toEqual(SUPPRESS);
});

test("delegating leaves the original to the configured behavior, or to Expo's default of not showing it", async () => {
  expect(await handle("delegate", true)).toEqual(DELEGATE);
  expect(await handle("delegate", false)).toEqual(SUPPRESS);
});

test("a notification Chime does not recognize follows the delegate and is never presented by Chime", async () => {
  expect(await handle("present", true, true)).toEqual(DELEGATE);
  expect(await handle("present", false, true)).toEqual(SUPPRESS);
});
