export const hasText = (value: string | undefined) =>
  typeof value === "string" && value.length > 0;
