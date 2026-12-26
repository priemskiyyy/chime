import type { ConsumerRegistration } from "src/types/ConsumerRegistration";
import type { InteractionHandler } from "src/world/types/InteractionHandler";
import type { Trace } from "src/world/types/Trace";
import type { World } from "src/world/types/World";

export type ScriptRun = {
  world: World;
  trace: Trace;
  consumer: {
    registration: ConsumerRegistration | null;
    live: boolean;
    ready: boolean;
  };
  handler: InteractionHandler;
  interactions: Map<string, number>;
  displays: string[];
  schedules: string[];
  fired: Set<string>;
  background: { registered: boolean; present: boolean };
};
