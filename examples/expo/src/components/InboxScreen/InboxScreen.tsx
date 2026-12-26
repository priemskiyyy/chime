import { useNotificationInteractions } from "@priemskiyyy/chime-react";
import { Tray } from "phosphor-react-native";
import type React from "react";

import { Card } from "src/components/Card/Card";
import { InteractionCard } from "src/components/InteractionCard/InteractionCard";
import { Screen } from "src/components/Screen/Screen";

export const InboxScreen: React.FunctionComponent = () => {
  const interactions = useNotificationInteractions();

  return (
    <Screen
      title="Interaction queue"
      hint="useNotificationInteractions(): the presses and actions Chime holds for Relay's one consumer, without their data."
    >
      {interactions.length === 0 ? (
        <Card
          title="Nothing is waiting"
          icon={Tray}
          badge={{ label: "0 queued", tone: "neutral" }}
          hint="Every press and action so far was handled at once. In Break, take Relay's server offline, then Reply on a banner from Try: it parks here with Retry and Discard."
        />
      ) : null}
      {interactions.map((interaction) => (
        <InteractionCard key={interaction.id} interaction={interaction} />
      ))}
    </Screen>
  );
};
