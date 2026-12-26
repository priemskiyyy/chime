import { ChimeError } from "src/utils/ChimeError";
import type { CombineOptions } from "src/types/CombineOptions";
import type { NotificationAdapter } from "src/types/NotificationAdapter";

export const validateCombination = ({
  transport,
  presenter,
}: CombineOptions<NotificationAdapter, NotificationAdapter>) => {
  const first = transport.descriptor;
  const second = presenter.descriptor;

  if (!first.operations.includes("push.register")) {
    throw new ChimeError({
      code: "INVALID_CONFIGURATION",
      operation: "combine",
      message: `transport "${first.id}" does not declare push.register. The transport must be the adapter that registers for push.`,
    });
  }

  if (!second.operations.includes("display")) {
    throw new ChimeError({
      code: "INVALID_CONFIGURATION",
      operation: "combine",
      message: `presenter "${second.id}" does not declare display. The presenter must be the adapter that shows local notifications.`,
    });
  }
};
