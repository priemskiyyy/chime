import type { TimelineEntry } from "src/lab/types/TimelineEntry";
import { createValueStore } from "src/utils/createValueStore";

const LENGTH = 200;

/** The timeline a lab writes to: Chime's events, the simulated device and Relay all add lines, and the screens read them newest first. */
export const createTimeline = () => {
  const entries = createValueStore<TimelineEntry[]>([]);
  let last = 0;

  return {
    log: { get: entries.get, subscribe: entries.subscribe },
    record: (entry: Omit<TimelineEntry, "id" | "timestamp">) => {
      last += 1;
      entries.set(
        [{ ...entry, id: last, timestamp: Date.now() }, ...entries.get()].slice(
          0,
          LENGTH,
        ),
      );
    },
  };
};
