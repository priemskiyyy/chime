import { useChime, useNotificationConsumer } from "@priemskiyyy/chime-react";
import { match } from "ts-pattern";

import { useLab } from "src/hooks/useLab";

/**
 * Relay's one interaction consumer. The interaction narrows by notification
 * type, then by action, so a reminder carries its note and a reply carries
 * its text as a string, with no assertion. A throw parks the interaction as
 * failed in the Inbox. Once Relay has sent a reply the notification is
 * dismissed: Android keeps an endless "sending" spinner on it until the app
 * updates or removes it, while iOS clears the notification itself when a
 * Reply action runs (observed on the simulator, for a pushed one), so only
 * Android needs this.
 */
export const useRelayConsumer = () => {
  const chime = useChime();
  const { app } = useLab();

  useNotificationConsumer(
    (interaction) =>
      match(interaction)
        .with({ type: "reminder" }, ({ data }) => {
          app.openConversation(data.conversation, data.note);
        })
        .with(
          { type: "message", action: "reply" },
          async ({ data, input, ref }) => {
            app.sendReply(data.conversation, input);

            if (ref !== null) {
              await chime.displayed.dismiss(ref);
            }
          },
        )
        .with({ type: "message" }, ({ data }) => {
          app.openConversation(data.conversation);
        })
        .exhaustive(),
    { scope: "relay-session" },
  );
};
