import { createSimulatedDevice } from "src/device/createSimulatedDevice";
import { createLab } from "src/lab/createLab";
import { createTimeline } from "src/lab/createTimeline";
import type { Lab } from "src/lab/types/Lab";

/** The web build runs on a simulated phone; the platform file, not a runtime check, picks it. */
export const startLab = (): Lab => {
  const timeline = createTimeline();

  const device = createSimulatedDevice({
    log: (line, tone) => {
      timeline.record({ source: "Device", line, tone });
    },
  });

  return createLab({
    adapter: device.adapter,
    execution: device.execution,
    device,
    timeline,
    runtime: "web, react-native-web",
  });
};
