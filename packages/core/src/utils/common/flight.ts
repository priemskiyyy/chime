import { createDeferred } from "src/utils/common/createDeferred";

export const flight = <TKey, TValue>(
  flights: Map<TKey, Promise<TValue>>,
  key: TKey,
  run: () => Promise<TValue>,
): Promise<TValue> => {
  // The map must hold the promise before `run` starts, because the part of `run` that
  // executes at once may read the key. The deferred is that promise.
  const deferred = createDeferred<TValue>();

  const release = () => {
    if (flights.get(key) === deferred.promise) {
      flights.delete(key);
    }
  };

  flights.set(key, deferred.promise);
  run().then(
    (value) => {
      release();
      deferred.resolve(value);
    },
    (error: unknown) => {
      release();
      deferred.reject(error);
    },
  );

  return deferred.promise;
};
