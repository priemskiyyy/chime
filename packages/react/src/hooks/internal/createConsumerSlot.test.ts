import { createConsumerSlot } from "src/hooks/internal/createConsumerSlot";
import { expect, test, vi } from "vitest";

const OPTIONS = { chime: {}, ready: true, scope: null };

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const create = () => {
  const slot = createConsumerSlot();
  const registration = { update: vi.fn(), dispose: vi.fn() };
  const consume = vi.fn(() => registration);
  const handleError = vi.fn();

  return { slot, registration, consume, handleError };
};

test("effects that run again in one commit, as after a fast refresh, keep the registration", async () => {
  const { slot, registration, consume, handleError } = create();

  slot.mount();
  slot.open(OPTIONS, consume, handleError);
  await flush();
  slot.unmount();
  slot.mount();
  await flush();

  expect(registration.dispose).not.toHaveBeenCalled();

  slot.unmount();
  await flush();

  expect(registration.dispose).toHaveBeenCalledTimes(1);
});

test("the scope that a commit brings counts before the consumer is registered again", async () => {
  const { slot, registration, consume, handleError } = create();

  slot.mount();
  slot.open(OPTIONS, consume, handleError);
  await flush();
  slot.open({ ...OPTIONS, scope: "bob" }, consume, handleError);

  expect(registration.update.mock.calls).toEqual([
    [{ ready: false, scope: "bob" }],
  ]);
  expect(registration.dispose).toHaveBeenCalledTimes(1);
  expect(consume).toHaveBeenCalledTimes(1);

  await flush();

  expect(consume).toHaveBeenCalledTimes(2);
});

test("the consumer of one Chime is never told the scope of another", async () => {
  const { slot, registration, consume, handleError } = create();

  slot.mount();
  slot.open(OPTIONS, consume, handleError);
  await flush();
  slot.open({ ...OPTIONS, chime: {}, scope: "bob" }, consume, handleError);
  await flush();

  expect(registration.update).not.toHaveBeenCalled();
  expect(registration.dispose).toHaveBeenCalledTimes(1);
  expect(consume).toHaveBeenCalledTimes(2);
});

test("a component that leaves before its microtask never registers", async () => {
  const { slot, consume, handleError } = create();

  slot.mount();
  slot.open(OPTIONS, consume, handleError);
  slot.unmount();
  slot.hide();
  await flush();

  expect(consume).not.toHaveBeenCalled();
  expect(handleError).not.toHaveBeenCalled();
});
