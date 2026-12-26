import { Flask } from "phosphor-react-native";
import type React from "react";

import { Card } from "src/components/Card/Card";
import { Screen } from "src/components/Screen/Screen";
import { SimulatedBreak } from "src/components/SimulatedBreak/SimulatedBreak";
import { useLab } from "src/hooks/useLab";

export const BreakScreen: React.FunctionComponent = () => {
  const { device } = useLab();

  return (
    <Screen
      title="Break the phone"
      hint="Each switch is something a real phone does. Relay starts healthy: flip one, then go back to Try."
    >
      {device === null ? (
        <Card
          title="Nothing to break on a real device"
          icon={Flask}
          badge={{ label: "Real device", tone: "positive" }}
          hint="These switches change a simulated phone, and this build runs the real SDK. Break it yourself: deny notifications in Settings, put the app in the background, turn on airplane mode, then watch Try, the Inbox and the Timeline answer."
        />
      ) : (
        <SimulatedBreak device={device} />
      )}
    </Screen>
  );
};
