import { notification } from "@priemskiyyy/chime";
import type { NotificationOf } from "@priemskiyyy/chime";
import { expectTypeOf } from "vitest";
import { z } from "zod";

export const schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      open: { title: "Open conversation", execution: "foreground" },
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string(),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
  reminder: z.string(),
};

expectTypeOf<keyof typeof schema>().toEqualTypeOf<"message" | "reminder">();

expectTypeOf<
  Extract<NotificationOf<typeof schema>, { type: "reminder" }>["data"]
>().toEqualTypeOf<string>();
