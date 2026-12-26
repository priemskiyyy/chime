import { afterEach, expect, test } from "vitest";

import { reserveResources } from "src/utils/internal/ownership/reserveResources";

afterEach(() => {
  globalThis.__priemskiyyy_chime_ownership = undefined;
});

test("duplicate resource claims roll back atomically and release is idempotent", () => {
  const key = {};
  const resource = { key, name: "notifications" };

  expect(() => reserveResources([resource, resource])).toThrow(
    expect.objectContaining({ code: "OWNERSHIP_CONFLICT" }),
  );

  const release = reserveResources([resource]);

  expect(() => reserveResources([resource])).toThrow(
    expect.objectContaining({ code: "OWNERSHIP_CONFLICT" }),
  );
  release();
  release();
  reserveResources([resource])();
});

test("a claim on one name leaves other names on the same key free", () => {
  const key = {};
  const release = reserveResources([{ key, name: "notifications" }]);

  reserveResources([{ key, name: "badge" }])();
  release();
});

test("a release frees only its own claim", () => {
  const key = {};
  const first = reserveResources([{ key, name: "notifications" }]);

  first();

  const second = reserveResources([{ key, name: "notifications" }]);

  first();

  expect(() => reserveResources([{ key, name: "notifications" }])).toThrow(
    expect.objectContaining({ code: "OWNERSHIP_CONFLICT" }),
  );
  second();
});

test("a registry from an incompatible version of the library refuses every claim", () => {
  globalThis.__priemskiyyy_chime_ownership = {
    // @ts-expect-error A later registry format is not the one this version writes.
    version: 2,
    claims: new WeakMap(),
  };

  expect(() => reserveResources([{ key: {}, name: "notifications" }])).toThrow(
    expect.objectContaining({
      code: "OWNERSHIP_CONFLICT",
      operation: "ownership.version",
    }),
  );
});
