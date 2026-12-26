import { expect, test } from "vitest";

import { createDeferred } from "src/utils/common/createDeferred";
import { flight } from "src/utils/common/flight";

test("the call is on the map before it runs, and gone once it settles", async () => {
  const flights = new Map<string, Promise<number>>();
  const pending = createDeferred<number>();
  let seen: Promise<number> | undefined;

  const call = flight(flights, "read", () => {
    seen = flights.get("read");

    return pending.promise;
  });

  expect(seen).toBe(call);
  expect(flights.get("read")).toBe(call);
  pending.resolve(7);

  expect(await call).toBe(7);
  expect(flights.has("read")).toBe(false);
});

test("a call that was replaced on the map does not remove its replacement", async () => {
  const flights = new Map<string, Promise<number>>();
  const pending = createDeferred<number>();
  const call = flight(flights, "read", () => pending.promise);
  const newer = Promise.resolve(2);

  flights.set("read", newer);
  pending.resolve(1);

  expect(await call).toBe(1);
  expect(flights.get("read")).toBe(newer);
});

test("a call that rejects rejects its caller and frees the key", async () => {
  const flights = new Map<string, Promise<number>>();
  const pending = createDeferred<number>();
  const failure = new Error("failed");
  const call = flight(flights, "read", () => pending.promise);
  const rejected = expect(call).rejects.toBe(failure);

  pending.reject(failure);
  await rejected;

  expect(flights.has("read")).toBe(false);
});
