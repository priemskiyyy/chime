const LENGTH = 24;
const TAIL = 4;

/** A long token with its middle left out, which is how the screens tell two apart at a glance. */
export const formatShortValue = (value: string) => {
  if (value.length <= LENGTH) {
    return value;
  }

  return `${value.slice(0, LENGTH - TAIL - 1)}…${value.slice(-TAIL)}`;
};
