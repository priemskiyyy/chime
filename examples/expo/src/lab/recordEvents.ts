import type { createRelayChime } from "src/chime/createRelayChime";
import { describeEvent } from "src/formatting/describeEvent";
import type { createTimeline } from "src/lab/createTimeline";

/** Records every event `chime.events.on` can hear into the timeline, and returns the call that stops it. The lab calls it before `start()`: `start()` reads the press that launched the app and emits it at once, before any screen has mounted, so a subscription made by a screen would miss it while the consumer still received it from the queue. */
export const recordEvents = ({
  chime,
  timeline,
}: {
  chime: ReturnType<typeof createRelayChime>;
  timeline: ReturnType<typeof createTimeline>;
}) => {
  const handleEvent = (input: Parameters<typeof describeEvent>[0]) => {
    timeline.record({
      source: `Chime ${input.name}`,
      ...describeEvent(input),
    });
  };

  const stops = [
    chime.events.on("received", (event) => {
      handleEvent({ name: "received", event });
    }),
    chime.events.on("interaction", (event) => {
      handleEvent({ name: "interaction", event });
    }),
    chime.events.on("invalid", (event) => {
      handleEvent({ name: "invalid", event });
    }),
    chime.events.on("unrecognized", (event) => {
      handleEvent({ name: "unrecognized", event });
    }),
    chime.events.on("registrationChanged", (event) => {
      handleEvent({ name: "registrationChanged", event });
    }),
    chime.events.on("error", (event) => {
      handleEvent({ name: "error", event });
    }),
  ];

  return () => {
    for (const stop of stops) {
      stop();
    }
  };
};
