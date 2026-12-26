import { ChimeError } from "src/utils/ChimeError";
import { noop } from "src/utils/common/noop";
import type { Command } from "src/world/types/Command";
import type { Outcome } from "src/world/types/Outcome";
import type { ScriptRun } from "src/world/types/ScriptRun";

const getRejectedOutcome = (error: unknown): Outcome => ({
  status: "rejected",
  code: error instanceof ChimeError ? error.code : "REJECTED",
  authorization: null,
  tokens: null,
  badge: null,
});

export const trackCommand = <TValue>(
  { world }: ScriptRun,
  command: Command,
  promise: Promise<TValue>,
  summarize: (value: TValue) => Outcome,
) => {
  promise
    .then((value) => summarize(value), getRejectedOutcome)
    .then((outcome) => {
      command.resolved = {
        tick: world.next(),
        clock: world.truth.clock,
        outcome,
      };
    })
    .catch(noop);
};
