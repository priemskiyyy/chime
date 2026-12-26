import fc from "fast-check";

export const BADGE_COUNT = fc.integer({ min: 0, max: 5 });
