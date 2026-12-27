import { z } from "zod";

/** What the server can tell a phone. */
export const schema = {
  message: z.object({ conversationId: z.string() }),
};
