import { expect, test } from "vitest";

import type { AdapterContext } from "src/types/AdapterContext";
import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import { ChimeError } from "src/utils/ChimeError";
import { observation, press } from "src/utils/Chime.fixture";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";

const descriptor: AdapterDescriptor = {
  id: "guarded",
  operations: ["display"],
  resources: [{ key: {}, name: "notifications" }],
  actions: { foreground: true, background: false, text: false },
};

test("the descriptor is a frozen copy that later changes to the original cannot reach", () => {
  const options = { ...descriptor, operations: [...descriptor.operations] };

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: options,
    acquire: () => ({ ports: {}, ready: Promise.resolve() }),
  });

  options.operations.push("badge.set");

  expect(adapter.descriptor.operations).toEqual(["display"]);
  expect(Object.isFrozen(adapter.descriptor)).toBe(true);
  expect(Object.isFrozen(adapter.descriptor.operations)).toBe(true);
  expect(Object.isFrozen(adapter.descriptor.resources)).toBe(true);
  expect(Object.isFrozen(adapter.descriptor.resources[0])).toBe(true);
  expect(Object.isFrozen(adapter.descriptor.actions)).toBe(true);
});

test("every ingress call is forwarded while the connection is active and dropped after", async () => {
  const heard: string[] = [];
  let active = true;
  const retained: AdapterContext[] = [];

  const adapter = createNotificationAdapter({
    native: {},
    descriptor,
    acquire: (context) => {
      retained.push(context);

      return { ports: {}, ready: Promise.resolve() };
    },
  });

  adapter.acquire({
    namespace: "app",
    owner: "guarded",
    definitions: new Map(),
    now: () => 0,
    active: () => active,
    cleanup: () => {},
    sink: {
      interaction: () => heard.push("interaction"),
      foreground: () => {
        heard.push("foreground");

        return "permit-original";
      },
      background: async () => {
        heard.push("background");
      },
      registration: () => heard.push("registration"),
      error: () => heard.push("error"),
    },
  });

  const [{ sink } = retained[0] ?? {}] = retained;

  if (sink === undefined) {
    throw new Error("The adapter never attached.");
  }

  const state = {
    endpoints: [],
    freshness: "current",
    subscription: "unknown",
  } satisfies Parameters<typeof sink.registration>[0];

  const error = new ChimeError({ code: "NATIVE_REJECTION", operation: "late" });

  const deliver = async () => {
    sink.interaction(press());
    sink.registration(state);
    sink.error(error);
    await sink.background(observation());

    return sink.foreground(observation());
  };

  expect(await deliver()).toBe("permit-original");
  expect(heard).toEqual([
    "interaction",
    "registration",
    "error",
    "background",
    "foreground",
  ]);

  active = false;
  heard.length = 0;

  expect(await deliver()).toBe("suppress-original");
  expect(heard).toEqual([]);
});
