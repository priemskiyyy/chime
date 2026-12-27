import type { ConsumerRegistration } from "src/types/ConsumerRegistration";
import type { Command } from "src/world/types/Command";
import type { InteractionHandler } from "src/world/types/InteractionHandler";
import type { Reaction } from "src/world/types/Reaction";
import type { Trace } from "src/world/types/Trace";
import type { World } from "src/world/types/World";
import type { WorldStep } from "src/world/types/WorldStep";

export type ScriptRun = {
  world: World;
  trace: Trace;
  consumer: {
    registration: ConsumerRegistration | null;
    live: boolean;
    ready: boolean;
    scope: string | null;
  };
  handler: InteractionHandler;
  interactions: Map<string, number>;
  displays: string[];
  schedules: string[];
  fired: Set<string>;
  dropped: Set<string>;
  last: { command: Command; controller: AbortController } | null;
  reactions: {
    callbacks: number;
    numbered: (Reaction & { index: number }) | null;
    planned: { act: WorldStep; index: number } | null;
  };
  background: { registered: boolean; present: boolean };
};
