export const assertUnreachable = (value: never): never => {
  throw new Error(`Unreachable variant: ${String(value)}`);
};
