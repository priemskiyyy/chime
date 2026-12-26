import type { NativeInteraction, NativeObservation } from "@priemskiyyy/chime";
import type { ExpoEvent } from "src/types/ExpoEvent";
import { REPEAT_WINDOW } from "src/utils/constants/repeats";

const getKey = (
  event: NativeObservation<ExpoEvent> | NativeInteraction<ExpoEvent>,
) => {
  if (!("kind" in event)) {
    if (event.payload === undefined) {
      return null;
    }

    return JSON.stringify(["received", event.payload]);
  }

  if (event.kind !== "action") {
    return null;
  }

  return JSON.stringify([
    "action",
    event.occurrence?.id ?? null,
    event.action,
    event.input ?? null,
  ]);
};

/**
 * Android hands one custom action tap to the live listener and to the
 * registered task with no shared id, and so can a push that carries no FCM
 * message id. This remembers what either path delivered for a short while so
 * the second sighting can be dropped. Anything a window or more away from the
 * current time, in either direction, is forgotten on the next call.
 */
export class Repeats {
  #recent = new Map<string, number>();

  seen = (
    event: NativeObservation<ExpoEvent> | NativeInteraction<ExpoEvent>,
    now: number,
  ) => {
    const key = getKey(event);

    if (key === null) {
      return false;
    }

    for (const [recent, at] of this.#recent) {
      if (Math.abs(now - at) >= REPEAT_WINDOW) {
        this.#recent.delete(recent);
      }
    }

    if (this.#recent.has(key)) {
      return true;
    }

    this.#recent.set(key, now);

    return false;
  };
}
