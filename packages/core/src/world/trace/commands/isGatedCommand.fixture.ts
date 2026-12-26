import type { Command } from "src/world/types/Command";

export const isGatedCommand = (command: Command) =>
  command.op === "display" ||
  command.op === "schedule" ||
  command.op === "present";
