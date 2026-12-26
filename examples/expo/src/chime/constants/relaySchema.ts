import { notification } from "@priemskiyyy/chime";
import { z } from "zod";

/**
 * The two notifications Relay sends and understands. A notification shows
 * every action its type declares, so a message carries Open and Reply and a
 * reminder carries Open.
 */
export const relaySchema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      open: { title: "Open", execution: "foreground" },
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string().min(1).max(280),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
  reminder: notification({
    schema: z.object({
      conversation: z.object({ id: z.string() }),
      note: z.string(),
    }),
    actions: { open: { title: "Open", execution: "foreground" } },
  }),
};
