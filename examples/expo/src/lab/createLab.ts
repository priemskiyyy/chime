import type {
  ExecutionContext,
  NotificationAdapter,
  ObservableValue,
} from "@priemskiyyy/chime";

import { createRelayChime } from "src/chime/createRelayChime";
import type { SimulatedDevice } from "src/device/types/SimulatedDevice";
import type { createTimeline } from "src/lab/createTimeline";
import { recordEvents } from "src/lab/recordEvents";
import { createRelayApp } from "src/relay/createRelayApp";
import { createValueStore } from "src/utils/createValueStore";

/**
 * Relay's boot code, shared by every platform file: its Chime over the adapter
 * the platform chose, its world and the timeline. Creating the lab starts the
 * Chime once, as an app does where it boots, and records its events from
 * before it starts. On a real device `device` is `null`; on the web it is the
 * simulated phone, and the Break tab can break it.
 */
export const createLab = ({
  adapter,
  execution,
  device,
  timeline,
  runtime,
}: {
  adapter: NotificationAdapter;
  execution: ObservableValue<ExecutionContext>;
  device: SimulatedDevice | null;
  timeline: ReturnType<typeof createTimeline>;
  runtime: string;
}) => {
  const policy = createValueStore<"present" | "suppress">("present");

  const app = createRelayApp({
    log: (line, tone) => {
      timeline.record({ source: "Relay", line, tone });
    },
  });

  const chime = createRelayChime({ adapter, execution, policy });
  const stopRecording = recordEvents({ chime, timeline });
  const started = chime.start();

  return {
    chime,
    app,
    device,
    runtime,
    execution,
    policy,
    timeline,
    started,
    dispose: () => {
      stopRecording();
      chime.dispose();
      device?.dispose();
    },
  };
};
