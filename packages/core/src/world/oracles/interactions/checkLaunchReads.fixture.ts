import { violate } from "src/world/oracles/violate.fixture";
import { getExecutionChange } from "src/world/trace/getExecutionChange.fixture";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

// Whether nobody had the app in front, the last time the world said so.
const isBehind = (trace: Trace, tick: number) => {
  const last = trace.changes
    .filter((change) => change.what === "execution" && change.tick < tick)
    .at(-1);

  if (last === undefined) {
    return false;
  }

  const { runtime, visibility } = getExecutionChange(last.value);

  return runtime === "headless" || visibility === "background";
};

export const checkLaunchReads = (trace: Trace): Violation[] => {
  const starts = trace.calls.filter(({ op }) => op === "ready");

  return starts.flatMap((start, index) => {
    const end = starts[index + 1]?.invoked ?? Infinity;

    const reads = trace.calls.filter(
      ({ op, invoked }) =>
        op === "initial" && invoked > start.invoked && invoked < end,
    );

    const [first] = reads;

    if (first === undefined) {
      return [];
    }

    // A start behind is owed one more read, and it can come after that start has failed and the next one has read as well.
    const isOwed = trace.calls.some(
      ({ op, invoked }) =>
        op === "initial" &&
        invoked <= first.invoked &&
        isBehind(trace, invoked),
    );

    const allowed = isOwed ? 2 : 1;

    if (reads.length <= allowed) {
      return [];
    }

    return [
      violate(
        "launch.asked-too-often",
        null,
        `the SDK was asked ${reads.length} times for the press that opened the app, ${allowed} allowed`,
      ),
    ];
  });
};
