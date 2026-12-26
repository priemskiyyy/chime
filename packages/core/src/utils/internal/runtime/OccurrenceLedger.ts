import type { ForegroundResolution } from "src/types/ForegroundResolution";
import type { NativeObservation } from "src/types/NativeObservation";
import {
  OCCURRENCE_CAPACITY,
  OCCURRENCE_CORRELATION_WINDOW,
  OCCURRENCE_RETENTION,
} from "src/utils/constants/ledger";

type Entry = {
  timestamp: number;
  provenance: NativeObservation["provenance"];
  resolution: ForegroundResolution | "headless" | null;
};

const getKey = (owner: string, kind: string, id: string) =>
  JSON.stringify([owner, kind, id]);

export class OccurrenceLedger {
  #entries = new Map<string, Entry>();

  accept = (
    owner: string,
    kind: string,
    event: NativeObservation,
    now: number,
  ) => {
    if (event.occurrence === null) {
      return true;
    }

    const key = getKey(owner, kind, event.occurrence.id);
    const previous = this.#entries.get(key);

    if (previous !== undefined) {
      const elapsed = Math.abs(now - previous.timestamp);
      const recent = elapsed < OCCURRENCE_CORRELATION_WINDOW;
      const cached = event.provenance === "initial";

      const authoritative =
        event.occurrence.confidence !== "heuristic" &&
        elapsed < OCCURRENCE_RETENTION;

      const correlated = recent && previous.provenance !== event.provenance;

      // A repeat is cached (an initial observation re-reports one already seen),
      // authoritative (a non-heuristic id, trusted for a day) or correlated (a second
      // path reporting it within the window).
      if (cached || authoritative || correlated) {
        return false;
      }
    }

    this.#entries.delete(key);
    this.#entries.set(key, {
      timestamp: now,
      provenance: event.provenance,
      resolution: null,
    });

    if (this.#entries.size > OCCURRENCE_CAPACITY) {
      for (const oldest of this.#entries.keys()) {
        this.#entries.delete(oldest);

        break;
      }
    }

    return true;
  };

  resolve = (
    owner: string,
    kind: string,
    event: NativeObservation,
    resolution: ForegroundResolution | "headless",
  ) => {
    if (event.occurrence === null) {
      return;
    }

    const entry = this.#entries.get(getKey(owner, kind, event.occurrence.id));

    if (entry !== undefined) {
      entry.resolution = resolution;
    }
  };

  resolution = (owner: string, kind: string, event: NativeObservation) => {
    if (event.occurrence === null) {
      return null;
    }

    return (
      this.#entries.get(getKey(owner, kind, event.occurrence.id))?.resolution ??
      null
    );
  };

  clear = () => {
    this.#entries.clear();
  };
}
