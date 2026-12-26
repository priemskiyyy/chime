import { expect, test } from "vitest";

import { EventBus } from "src/utils/common/EventBus";

test("event observer failures are contained and new registrations wait for the next event", async () => {
  const values: number[] = [];
  let errors = 0;

  const bus = new EventBus<{ number: number }>(() => {
    errors += 1;
  });

  bus.on("number", () => {
    throw new Error("secret");
  });
  bus.on("number", async () => {
    throw new Error("secret");
  });
  bus.on("number", (value) => {
    values.push(value);
    bus.on("number", (next) => {
      values.push(next * 10);
    });
  });
  bus.emit("number", 1);
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();

  expect(values).toEqual([1]);
  expect(errors).toBe(2);

  bus.close();
  bus.emit("number", 2);
  bus.on("number", () => undefined)();

  expect(values).toEqual([1]);
});

test("a handler removed by an earlier handler is skipped for that event", () => {
  const calls: string[] = [];
  const bus = new EventBus<{ number: number }>(() => {});

  let removeSecond = () => {};

  bus.on("number", () => {
    calls.push("first");
    removeSecond();
  });
  removeSecond = bus.on("number", () => {
    calls.push("second");
  });
  bus.emit("number", 1);

  expect(calls).toEqual(["first"]);
});

test("an event nobody listens to is dropped quietly", () => {
  const bus = new EventBus<{ number: number; text: string }>(() => {});
  const seen: number[] = [];

  bus.on("number", (value) => {
    seen.push(value);
  });
  bus.emit("text", "ignored");

  expect(seen).toEqual([]);
});
