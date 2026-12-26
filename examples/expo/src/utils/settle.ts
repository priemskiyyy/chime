/** Waits for a call whose answer a store already shows. Chime's calls resolve with results instead of rejecting, so a rejection here is a bug, and it is logged. */
export const settle = (promise: Promise<unknown>) => {
  promise.catch((error: unknown) => {
    console.error(error);
  });
};
