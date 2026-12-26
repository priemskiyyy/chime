import type { Delivery } from "src/device/types/Delivery";
import type { Status } from "src/types/Status";

/** What the simulated phone did with a push, in words. */
export const DELIVERIES = {
  shown: {
    tone: "positive",
    label: "Shown",
    detail:
      "Chime told the OS to present it, and the banner is on screen. Tap it, or use its buttons.",
  },
  background: {
    tone: "info",
    label: "Shown by the OS",
    detail:
      "The app was behind, so the OS showed the banner on its own. The app was not told.",
  },
  dropped: {
    tone: "warning",
    label: "Dropped",
    detail:
      "Notifications are not allowed, so the OS never showed it and the app was not told.",
  },
  unrecognized: {
    tone: "warning",
    label: "Not recognized",
    detail:
      "The push carries no Chime data, so Chime left it to the OS default, which shows nothing here. See the unrecognized event in the timeline.",
  },
  kept: {
    tone: "neutral",
    label: "Kept from showing",
    detail:
      "Chime received it, and the foreground policy told the OS not to show it. See the received event in the timeline.",
  },
} satisfies Record<Delivery, Status>;
