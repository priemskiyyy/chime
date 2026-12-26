import type { Trace } from "src/world/types/Trace";

const getHandler = ({ ended }: Trace["handlerCalls"][number]) => {
  if (ended === null) {
    return "unfinished";
  }

  if (ended.aborted) {
    return "abandoned";
  }

  return "completed";
};

export const describeTrace = (trace: Trace): string[] => [
  `runs ${trace.timers}`,
  ...trace.commands.flatMap(({ op, phase, resolved }) => [
    `${op} -> ${resolved?.outcome.status}/${resolved?.outcome.code}`,
    `phase ${phase} ${op === "start" ? "start" : "command"}`,
  ]),
  ...trace.calls.map(({ op, mode, outcome }) => `sdk ${op} ${mode}/${outcome}`),
  ...trace.deliveries.map(({ how }) => `delivery ${how}`),
  ...trace.handlerCalls.map((call) => `handler ${getHandler(call)}`),
  ...trace.changes.flatMap(({ what, value }) => {
    if (what !== "execution") {
      return [];
    }

    return [`world execution ${String(value)}`];
  }),
  `permission publishes ${trace.notes.length > 0}`,
];
