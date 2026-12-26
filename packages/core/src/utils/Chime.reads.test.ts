import { afterEach, expect, test, vi } from "vitest";
import { z } from "zod";

import type { NativePorts } from "src/types/NativePorts";
import { Chime } from "src/utils/Chime";
import { createDeferred } from "src/utils/common/createDeferred";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";

const schema = { message: z.string() };

afterEach(() => vi.useRealTimers());

const start = async (ports: NativePorts) => {
  const client = new Chime({
    adapter: createNotificationAdapter({
      native: {},
      descriptor: {
        id: "reader",
        operations: ["displayed.list", "scheduled.list", "settings.open"],
        resources: [],
        actions: { foreground: true, background: false, text: false },
      },
      acquire: () => ({ ports, ready: Promise.resolve() }),
    }),
    schema,
  });

  await client.start();

  return client;
};

test("a list that throws as it is asked for fails as a native rejection with no native text", async () => {
  const client = await start({
    displayed: {
      list: () => {
        throw new Error("secret token");
      },
      dismiss: () => Promise.reject(new Error("unused")),
    },
  });

  const result = await client.displayed.list();

  expect(result).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "displayed.list" },
  });
  expect(JSON.stringify(result)).not.toContain("secret");
  client.dispose();
});

test("a list that rejects, or never answers, fails without hanging the caller", async () => {
  vi.useFakeTimers();

  const held = createDeferred<{
    refs: [];
    completeness: "complete";
  }>();

  let list = () => held.promise;

  const client = await start({
    scheduled: {
      list: () => list(),
      cancel: () => Promise.reject(new Error("unused")),
    },
  });

  const slow = client.scheduled.list();

  await vi.advanceTimersByTimeAsync(10_000);

  expect(await slow).toMatchObject({
    status: "failed",
    error: {
      code: "TIMEOUT",
      operation: "scheduled.list",
      outcome: "unknown",
    },
  });

  list = () => Promise.reject(new Error("secret token"));

  const rejected = await client.scheduled.list();

  expect(rejected).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", outcome: "unknown" },
  });
  expect(JSON.stringify(rejected)).not.toContain("secret");
  client.dispose();
});

test("opening the settings reports a throw and an absent port without calling anything", async () => {
  const client = await start({
    permissions: {
      read: () => Promise.reject(new Error("unused")),
      settings: () => {
        throw new Error("secret token");
      },
    },
  });

  expect(await client.permissions.openSettings()).toMatchObject({
    status: "failed",
    error: { code: "NATIVE_REJECTION", operation: "settings.open" },
  });
  client.dispose();

  const bare = await start({});

  expect(await bare.permissions.openSettings()).toMatchObject({
    status: "failed",
    error: { code: "UNSUPPORTED_OPERATION", operation: "settings.open" },
  });
  bare.dispose();
});
