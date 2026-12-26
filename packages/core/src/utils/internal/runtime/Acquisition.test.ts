import { expect, test, vi } from "vitest";

import { Acquisition } from "src/utils/internal/runtime/Acquisition";

const create = () => {
  const open = vi.fn<() => void>();
  const close = vi.fn<() => void>();

  return { acquisition: new Acquisition({ open, close }), open, close };
};

test("the first holder opens and the last one to leave closes", () => {
  const { acquisition, open, close } = create();

  acquisition.hold("startup");
  acquisition.hold("background");

  expect(open).toHaveBeenCalledOnce();

  acquisition.release("startup");

  expect(close).not.toHaveBeenCalled();

  acquisition.release("background");

  expect(close).toHaveBeenCalledOnce();
});

test("holding again, or releasing what is not held, changes nothing", () => {
  const { acquisition, open, close } = create();

  acquisition.release("background");
  acquisition.hold("startup");
  acquisition.hold("startup");
  acquisition.release("background");

  expect(open).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();

  acquisition.release("startup");
  acquisition.release("startup");

  expect(close).toHaveBeenCalledOnce();
});

test("every open and every close starts a new generation", () => {
  const { acquisition } = create();

  expect(acquisition.generation).toBe(0);
  acquisition.hold("startup");
  acquisition.hold("background");

  expect(acquisition.generation).toBe(1);
  acquisition.release("startup");

  expect(acquisition.generation).toBe(1);
  acquisition.release("background");

  expect(acquisition.generation).toBe(2);
  acquisition.hold("background");

  expect(acquisition.generation).toBe(3);
});

test("a holder whose open threw is never held and its failed generation is already over", () => {
  const close = vi.fn<() => void>();
  let attempts = 0;

  const open = vi.fn<() => void>(() => {
    attempts += 1;

    if (attempts === 1) {
      throw new Error("attach failed");
    }
  });

  const acquisition = new Acquisition({ open, close });

  expect(() => acquisition.hold("startup")).toThrow("attach failed");
  expect(acquisition.generation).toBe(2);

  acquisition.release("startup");

  expect(close).not.toHaveBeenCalled();
  expect(acquisition.generation).toBe(2);

  acquisition.hold("background");

  expect(open).toHaveBeenCalledTimes(2);
  expect(acquisition.generation).toBe(3);

  acquisition.release("background");

  expect(close).toHaveBeenCalledOnce();
});
