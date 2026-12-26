import { expectTypeOf } from "vitest";
import { z } from "zod";

import type { ForegroundInteractionOf } from "src/types/ForegroundInteractionOf";
import type { InteractionOf } from "src/types/InteractionOf";
import type { NotificationContent } from "src/types/NotificationContent";
import type { NotificationOf } from "src/types/NotificationOf";
import type { NotificationRef } from "src/types/NotificationRef";
import { notification } from "src/utils/notification";

export const schema = {
  message: notification({
    schema: z.object({ conversation: z.object({ id: z.string() }) }),
    actions: {
      reply: {
        title: "Reply",
        execution: "foreground",
        input: z.string(),
        text: { placeholder: "Reply", submit: "Send" },
      },
    },
  }),
};

type Notification = {
  type: "message";
  data: { conversation: { id: string } };
  event: { id: string };
  content: NotificationContent;
  ref: NotificationRef | null;
  expires: { at: number } | null;
  created: { at: number } | null;
  audience: { account?: { id: string }; user?: { id: string } } | null;
};

type Reply = {
  type: "message";
  data: { conversation: { id: string } };
  event: { id: string };
  content: NotificationContent;
  ref: NotificationRef | null;
  expires: { at: number } | null;
  created: { at: number } | null;
  audience: { account?: { id: string }; user?: { id: string } } | null;
  interaction: { id: string };
  captured: { at: number };
  kind: "action";
  action: "reply";
  input: string;
  execution: "foreground";
};

// An intersection is not equal to its merged object, so these pin that a narrowed value is one flat object, which is what a hover shows.
expectTypeOf<NotificationOf<typeof schema>>().toEqualTypeOf<Notification>();
expectTypeOf<
  Extract<InteractionOf<typeof schema>, { action: "reply" }>
>().toEqualTypeOf<Reply>();
expectTypeOf<
  Extract<ForegroundInteractionOf<typeof schema>, { action: "reply" }>
>().toEqualTypeOf<Reply>();
