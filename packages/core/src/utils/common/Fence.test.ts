import { expect, test, vi } from "vitest";

import { Fence } from "src/utils/common/Fence";

const create = () => {
  const commit = vi.fn<(value: string) => void>();

  return { fence: new Fence<string>(commit), commit };
};

test("the newest operation commits and an older one that settles after it is dropped", () => {
  const { fence, commit } = create();
  const older = fence.begin();
  const newer = fence.begin();

  expect(fence.current(older)).toBe(false);
  expect(fence.current(newer)).toBe(true);
  fence.succeed(newer, "newer");
  fence.succeed(older, "older");

  expect(commit.mock.calls).toEqual([["newer"]]);
});

test("an older success waits while the newest operation is in flight and loses to its success", () => {
  const { fence, commit } = create();
  const older = fence.begin();
  const newer = fence.begin();

  fence.succeed(older, "older");

  expect(commit).not.toHaveBeenCalled();
  fence.succeed(newer, "newer");

  expect(commit.mock.calls).toEqual([["newer"]]);
});

test("an older success that waited is committed when the newest operation fails", () => {
  const { fence, commit } = create();
  const older = fence.begin();
  const newer = fence.begin();

  fence.succeed(older, "older");

  expect(fence.fail(newer)).toBe(true);
  expect(commit.mock.calls).toEqual([["older"]]);
});

test("an older success that settles after the newest operation failed is committed at once", () => {
  const { fence, commit } = create();
  const older = fence.begin();
  const newer = fence.begin();

  expect(fence.fail(newer)).toBe(true);
  expect(commit).not.toHaveBeenCalled();
  fence.succeed(older, "older");

  expect(commit.mock.calls).toEqual([["older"]]);
});

test("a failure that is not the newest word is not reported and commits nothing", () => {
  const { fence, commit } = create();
  const older = fence.begin();

  fence.begin();

  expect(fence.fail(older)).toBe(false);
  expect(commit).not.toHaveBeenCalled();
});

test("of several waiting successes only the newest is kept", () => {
  const { fence, commit } = create();
  const first = fence.begin();
  const second = fence.begin();
  const third = fence.begin();

  fence.succeed(second, "second");
  fence.succeed(first, "first");

  expect(fence.fail(third)).toBe(true);
  expect(commit.mock.calls).toEqual([["second"]]);
});

test("a newer waiting success replaces an older one that waited first", () => {
  const { fence, commit } = create();
  const first = fence.begin();
  const second = fence.begin();
  const third = fence.begin();

  fence.succeed(first, "first");
  fence.succeed(second, "second");

  expect(fence.fail(third)).toBe(true);
  expect(commit.mock.calls).toEqual([["second"]]);
});

test("a failure with nothing waiting commits nothing", () => {
  const { fence, commit } = create();
  const operation = fence.begin();

  expect(fence.fail(operation)).toBe(true);
  expect(commit).not.toHaveBeenCalled();
});

test("a success after its own failure still commits while it is the newest", () => {
  const { fence, commit } = create();
  const operation = fence.begin();

  expect(fence.fail(operation)).toBe(true);
  fence.succeed(operation, "late");

  expect(commit.mock.calls).toEqual([["late"]]);
});

test("superseding drops every operation in flight and anything waiting", () => {
  const { fence, commit } = create();
  const older = fence.begin();
  const newer = fence.begin();

  fence.succeed(older, "older");
  fence.supersede();
  fence.succeed(newer, "newer");

  expect(fence.current(newer)).toBe(false);
  expect(fence.fail(newer)).toBe(false);
  expect(commit).not.toHaveBeenCalled();
});

test("an operation begun after a supersede commits normally", () => {
  const { fence, commit } = create();

  fence.supersede();
  fence.succeed(fence.begin(), "fresh");

  expect(commit.mock.calls).toEqual([["fresh"]]);
});
