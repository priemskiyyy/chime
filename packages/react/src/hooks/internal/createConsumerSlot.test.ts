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
