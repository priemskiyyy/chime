export const settleMicrotasks = async () => {
  for (let turn = 0; turn < 120; turn += 1) {
    await Promise.resolve();
  }
};
