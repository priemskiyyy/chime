import type { Tone } from "src/types/Tone";

/** Each tone as a dot or a bar, a soft background, and the ink that reads on it: the classes of the `@theme` tokens in `global.css`. */
export const TONE_CLASSES = {
  neutral: {
    strong: "bg-neutral",
    soft: "bg-neutral-soft",
    ink: "text-neutral-ink",
  },
  positive: {
    strong: "bg-positive",
    soft: "bg-positive-soft",
    ink: "text-positive-ink",
  },
  warning: {
    strong: "bg-warning",
    soft: "bg-warning-soft",
    ink: "text-warning-ink",
  },
  danger: {
    strong: "bg-danger",
    soft: "bg-danger-soft",
    ink: "text-danger-ink",
  },
  accent: {
    strong: "bg-accent",
    soft: "bg-accent-soft",
    ink: "text-accent-ink",
  },
  info: { strong: "bg-info", soft: "bg-info-soft", ink: "text-info-ink" },
} satisfies Record<Tone, { strong: string; soft: string; ink: string }>;
