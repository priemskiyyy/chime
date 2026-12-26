import type { PushPreset } from "src/device/types/PushPreset";

/** The pushes Relay's server can send, in the order the Try tab lists them. */
export const PUSH_PRESETS: PushPreset[] = [
  {
    id: "message",
    label: "Ada writes in #design",
    content: {
      title: "Ada in #design",
      body: "Can you look at the launch mocks before standup?",
    },
    createRequest: (event) => ({
      type: "message",
      event,
      data: { conversation: { id: "design" } },
    }),
  },
  {
    id: "reminder",
    label: "Reminder for #launch",
    content: {
      title: "Reminder: #launch",
      body: "Review the release notes today.",
    },
    createRequest: (event) => ({
      type: "reminder",
      event,
      data: {
        conversation: { id: "launch" },
        note: "Review the release notes today.",
      },
    }),
  },
  {
    id: "plain",
    label: "A push with no Chime data",
    content: {
      title: "Relay weekly digest",
      body: "Seven new messages this week.",
    },
    createRequest: () => null,
  },
];
