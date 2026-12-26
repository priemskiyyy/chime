import type { Command } from "src/world/types/Command";

export const isSnapshotCommand = (command: Command) =>
  command.op === "permissions.request" ||
  command.op === "permissions.refresh" ||
  command.op === "push.register" ||
  command.op === "push.refresh";
