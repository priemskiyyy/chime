import type { Command } from "src/world/types/Command";
import type { SdkOp } from "src/world/types/SdkOp";

export type FreshnessDomain = {
  name: string;
  ops: SdkOp[];
  change: "permission" | "token" | "badge";
  value: (command: Command) => string | number | null;
  truth: (command: Command) => string | number;
};
