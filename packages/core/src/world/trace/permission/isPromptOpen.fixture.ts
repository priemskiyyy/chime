import type { Trace } from "src/world/types/Trace";

export const isPromptOpen = (
  trace: Trace,
  window: { from: number; to: number },
) =>
  trace.commands.some(
    ({ op, issued, resolved }) =>
      op === "permissions.request" &&
      issued < window.to &&
      (resolved === null || resolved.tick > window.from),
  );
