// A clock that is set back would leave more time than the caller gave.
export const getRemaining = (
  { timeout }: { timeout: number },
  deadline: number,
  now: number,
) => Math.max(0, Math.min(timeout, deadline - now));
