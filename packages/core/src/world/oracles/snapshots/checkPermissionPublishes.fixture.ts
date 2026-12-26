import { violate } from "src/world/oracles/violate.fixture";
import type { PermissionNote } from "src/world/types/PermissionNote";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const isSame = (left: PermissionNote, right: PermissionNote) =>
  left.authorization === right.authorization &&
  left.canAsk === right.canAsk &&
  left.settings === right.settings &&
  left.status === right.status &&
  left.refreshing === right.refreshing &&
  left.error === right.error &&
  left.checked === right.checked;

export const checkPermissionPublishes = (trace: Trace): Violation[] =>
  trace.notes.flatMap((note, index) => {
    const before = trace.notes[index - 1];

    if (
      before === undefined ||
      note.status !== "ready" ||
      before.status !== "ready" ||
      !isSame(before, note)
    ) {
      return [];
    }

    return [
      violate(
        "permissions.redundant-publish",
        null,
        `permissions.subscribe was told twice (ticks ${before.tick} and ${note.tick}) about the same ready snapshot: ${note.authorization}, checked at ${note.checked}`,
      ),
    ];
  });
