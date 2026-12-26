import type { ScriptEntry } from "src/world/types/ScriptEntry";

export const minimizeScript = async (
  script: ScriptEntry[],
  fails: (candidate: ScriptEntry[]) => Promise<boolean>,
): Promise<ScriptEntry[]> => {
  let current = script;
  let changed = true;

  while (changed) {
    changed = false;

    for (let index = current.length - 1; index >= 0; index -= 1) {
      const candidate = current.filter((_, position) => position !== index);

      if (await fails(candidate)) {
        current = candidate;
        changed = true;
      }
    }

    for (const [index, entry] of current.entries()) {
      if (entry.then === "settle") {
        continue;
      }

      const candidate = current.map((other, position): ScriptEntry => {
        if (position !== index) {
          return other;
        }

        return { step: other.step, then: "settle" };
      });

      if (await fails(candidate)) {
        current = candidate;
        changed = true;
      }
    }
  }

  return current;
};
