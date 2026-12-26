import type { Command } from "src/world/types/Command";
import type { SdkCall } from "src/world/types/SdkCall";

export type JudgedCommand = {
  command: Command;
  resolved: NonNullable<Command["resolved"]>;
  calls: SdkCall[];
};
