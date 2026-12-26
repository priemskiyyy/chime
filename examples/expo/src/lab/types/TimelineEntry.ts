import type { Tone } from "src/types/Tone";

/** One line of the timeline: a Chime event, or what the device or Relay did beside it. */
export type TimelineEntry = {
  id: number;
  timestamp: number;
  source: string;
  line: string;
  tone: Tone;
};
