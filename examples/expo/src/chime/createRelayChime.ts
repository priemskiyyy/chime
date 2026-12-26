import { Chime } from "@priemskiyyy/chime";
import type {
  ExecutionContext,
  NotificationAdapter,
  ObservableValue,
} from "@priemskiyyy/chime";

import { relaySchema } from "src/chime/constants/relaySchema";

/**
 * Relay's Chime over whichever adapter the platform file chose. Creating it
 * acquires nothing; the lab starts it.
 */
export const createRelayChime = ({
  adapter,
  execution,
  policy,
}: {
  adapter: NotificationAdapter;
  execution: ObservableValue<ExecutionContext>;
  policy: ObservableValue<"present" | "suppress">;
}) =>
  new Chime({
    adapter,
    schema: relaySchema,
    namespace: "relay",
    execution,
    foreground: () => ({ action: policy.get() }),
    diagnostics: { history: 100 },
  });
