import { expect, test } from "vitest";

import { copyJson } from "src/utils/common/copyJson";
import { getUtf8Size } from "src/utils/common/getUtf8Size";
import type { JsonValue } from "src/types/JsonValue";
import { PROTOCOL_LIMITS } from "src/utils/constants/limits";

test("JSON bounds reject cycles, nonfinite values, accessors and sparse arrays", () => {
  const cycle: { child?: object } = {};

  cycle.child = cycle;

  // @ts-expect-error Cyclic non-JSON objects cannot satisfy the wire contract.
  expect(() => copyJson(cycle, PROTOCOL_LIMITS)).toThrow(
    expect.objectContaining({ code: "INVALID_PAYLOAD" }),
  );
  expect(() => copyJson(Number.POSITIVE_INFINITY, PROTOCOL_LIMITS)).toThrow(
    expect.objectContaining({ code: "INVALID_PAYLOAD" }),
  );
  expect(() => copyJson(new Array<string>(2), PROTOCOL_LIMITS)).toThrow(
    expect.objectContaining({ code: "INVALID_PAYLOAD" }),
  );
  expect(() =>
    copyJson(
      {
        get secret(): never {
          throw new Error("must not run");
        },
      },
      PROTOCOL_LIMITS,
    ),
  ).toThrow("json.accessor");
  expect(() => copyJson({ key: undefined }, PROTOCOL_LIMITS)).toThrow(
    "json.undefined",
  );
  expect(() =>
    copyJson({ a: { b: 1 } }, { ...PROTOCOL_LIMITS, depth: 1 }),
  ).toThrow("json.depth");
  expect(() => copyJson([1, 2], { ...PROTOCOL_LIMITS, entries: 1 })).toThrow(
    "json.entries",
  );
  expect(getUtf8Size("aé世😀")).toBe(10);
});

const isRecord = (value: unknown): value is Record<string, JsonValue> =>
  typeof value === "object" && value !== null;

test("only plain objects and arrays are copied, and the copy is frozen", () => {
  expect(() =>
    // @ts-expect-error A Date is not JSON.
    copyJson(new Date(0), PROTOCOL_LIMITS),
  ).toThrow(expect.objectContaining({ code: "INVALID_PAYLOAD" }));
  expect(() =>
    // @ts-expect-error A Map is not JSON.
    copyJson(new Map(), PROTOCOL_LIMITS),
  ).toThrow("json.object");

  const bare: unknown = Object.create(null);

  if (!isRecord(bare)) {
    throw new Error("Expected an object.");
  }

  bare.name = "x";

  const copied = copyJson({ list: [1, { deep: true }], bare }, PROTOCOL_LIMITS);

  expect(copied).toEqual({ list: [1, { deep: true }], bare: { name: "x" } });
  expect(Object.isFrozen(copied)).toBe(true);
});

test("symbol keys are refused", () => {
  const hidden = Symbol("hidden");

  expect(() =>
    // @ts-expect-error A symbol key is not JSON.
    copyJson({ [hidden]: 1 }, PROTOCOL_LIMITS),
  ).toThrow("json.entries");
});
