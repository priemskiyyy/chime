import { noop } from "src/utils/common/noop";

export const createDeferred = <TValue>() => {
  let resolve: (value: TValue) => void = noop;
  let reject: (error: unknown) => void = noop;

  const promise = new Promise<TValue>((complete, fail) => {
    resolve = complete;
    reject = fail;
  });

  return { promise, resolve, reject };
};
