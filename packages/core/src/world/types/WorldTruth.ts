import type { Truth } from "src/world/types/Truth";

export type WorldTruth = Truth & {
  answer: "authorized" | "denied";
  clock: number;
};
