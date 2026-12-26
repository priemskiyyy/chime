import type { EnvelopeRequest, NotificationContent } from "@priemskiyyy/chime";

import type { RelaySchema } from "src/chime/types/RelaySchema";

/** A push Relay's server can send: the text the OS shows, and the typed request its sender encodes into `data.chime`, or none for a push that carries no envelope. */
export type PushPreset = {
  id: "message" | "reminder" | "plain";
  label: string;
  content: NotificationContent;
  createRequest: (event: { id: string }) => EnvelopeRequest<RelaySchema> | null;
};
