import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

import * as api from "src/index";

test("the package exposes the provider and the eight hooks, and nothing else", () => {
  expect(Object.keys(api).sort()).toEqual([
    "ChimeProvider",
    "useChime",
    "useChimeStatus",
    "useNotificationBadge",
    "useNotificationConsumer",
    "useNotificationEvent",
    "useNotificationInteractions",
    "useNotificationPermission",
    "usePushRegistration",
  ]);
});

test("the public types are exactly these, so a new one is always deliberate", () => {
  const source = readFileSync(join(import.meta.dirname, "index.ts"), "utf8");

  const names = Array.from(
    source.matchAll(/^export type \{([^}]+)\}/gm),
  ).flatMap(([, list = ""]) =>
    Array.from(list.matchAll(/\w+/g), ([name]) => name),
  );

  expect(names).toEqual([
    "ChimeProviderProps",
    "Register",
    "RegisteredChime",
    "RegisteredEndpoint",
    "RegisteredNativeEvent",
    "RegisteredSchema",
    "RegisteredEvents",
    "RegisteredInteraction",
  ]);
});
