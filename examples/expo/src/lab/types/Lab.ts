import type { createLab } from "src/lab/createLab";

/** Relay's boot: its Chime, its world, the timeline, and the simulated phone when there is no real one. */
export type Lab = ReturnType<typeof createLab>;
