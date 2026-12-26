import type { Tone } from "src/types/Tone";

/** A state in words: the short label a pill carries, the tone it is drawn in and one sentence of what it means. */
export type Status = { label: string; tone: Tone; detail: string };
