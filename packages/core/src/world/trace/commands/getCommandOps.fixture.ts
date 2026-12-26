import type { Command } from "src/world/types/Command";
import type { SdkOp } from "src/world/types/SdkOp";

export const getCommandOps = (command: Command): SdkOp[] => {
  if (command.op === "display" || command.op === "present") {
    return ["display", "schedule"];
  }

  if (command.op === "schedule") {
    return ["schedule"];
  }

  if (command.op === "dismiss") {
    return ["dismiss"];
  }

  if (command.op === "cancel") {
    return ["cancel"];
  }

  if (command.op === "badge.set") {
    return ["badge.set"];
  }

  if (command.op === "badge.refresh") {
    return ["badge.read"];
  }

  if (command.op === "push.register" || command.op === "push.refresh") {
    return ["push.register", "push.refresh"];
  }

  if (
    command.op === "permissions.refresh" ||
    command.op === "permissions.request"
  ) {
    return ["permission.read", "permission.request"];
  }

  return ["ready"];
};
