export const waitForMacrotask = () =>
  new Promise<void>((resolve) => setImmediate(resolve));
