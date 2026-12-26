export const isExpired = (expires: { at: number } | null, now: number) =>
  expires !== null && expires.at <= now;
