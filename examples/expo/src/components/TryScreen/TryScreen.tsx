import { useChime } from "@priemskiyyy/chime-react";
import type React from "react";
import { BadgeCard } from "src/components/BadgeCard/BadgeCard";
import { DeliveryCard } from "src/components/DeliveryCard/DeliveryCard";
import { PermissionCard } from "src/components/PermissionCard/PermissionCard";
import { PushCard } from "src/components/PushCard/PushCard";
import { RelayCard } from "src/components/RelayCard/RelayCard";
import { Screen } from "src/components/Screen/Screen";
import { ServerCard } from "src/components/ServerCard/ServerCard";

export const TryScreen: React.FunctionComponent = () => {
  const { operations } = useChime();

  return (
    <Screen
      title="Send Relay a notification"
      hint="Work down the cards. Each one names the Chime call it makes and shows what came back."
    >
      <RelayCard />
      <PermissionCard />
      <PushCard />
      <DeliveryCard />
      <ServerCard />
      {operations.includes("badge.set") ? <BadgeCard /> : null}
    </Screen>
  );
};
