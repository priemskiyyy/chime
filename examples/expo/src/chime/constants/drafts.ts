import type { LocalNotificationRequest } from "@priemskiyyy/chime";

import type { RelaySchema } from "src/chime/types/RelaySchema";

/** The notifications the Try tab shows: Ada's message now, and a reminder later. Each id names it on the device, so showing it again replaces it instead of stacking a second one. */
export const DRAFTS = {
  message: {
    id: "relay-message",
    type: "message",
    data: { conversation: { id: "design" } },
    content: {
      title: "Ada in #design",
      body: "Can you look at the launch mocks before standup?",
    },
  },
  reminder: {
    id: "relay-reminder",
    type: "reminder",
    data: {
      conversation: { id: "launch" },
      note: "Review the release notes today.",
    },
    content: {
      title: "Reminder: #launch",
      body: "Review the release notes today.",
    },
  },
} satisfies Record<keyof RelaySchema, LocalNotificationRequest<RelaySchema>>;
