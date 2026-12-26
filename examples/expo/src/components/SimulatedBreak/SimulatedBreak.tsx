import { useChime, useNotificationPermission } from "@priemskiyyy/chime-react";
import { ArrowsClockwise, Flask } from "phosphor-react-native";
import type React from "react";
import { View } from "react-native";

import { Button } from "src/components/Button/Button";
import { Card } from "src/components/Card/Card";
import { SwitchRow } from "src/components/SwitchRow/SwitchRow";
import type { SimulatedDevice } from "src/device/types/SimulatedDevice";
import { useLab } from "src/hooks/useLab";
import { useObservable } from "src/hooks/useObservable";
import { settle } from "src/utils/settle";

type SimulatedBreakProps = { device: SimulatedDevice };

export const SimulatedBreak: React.FunctionComponent<SimulatedBreakProps> = ({
  device,
}) => {
  const chime = useChime();
  const { app } = useLab();
  const permission = useNotificationPermission();
  const state = useObservable(device.state);
  const execution = useObservable(device.execution);
  const offline = useObservable(app.offline);

  const handleDeniedToggle = (denied: boolean) => {
    device.setDenied(denied);
    settle(chime.permissions.refresh());
  };

  return (
    <>
      <Card
        title="The phone"
        icon={Flask}
        badge={{ label: "Simulated", tone: "warning" }}
        hint="Four things that go wrong on a real phone."
      >
        <SwitchRow
          label="Notifications denied"
          description="The person turned notifications off in Settings. Chime reads the permission again before every display and schedule, and when the app comes back to the front."
          hint="press Display now on Try: Chime has read the denial and reports Failed: PERMISSION_REQUIRED without calling the SDK."
          on={permission.authorization === "denied"}
          onToggle={handleDeniedToggle}
        />
        <SwitchRow
          label="Display fails"
          description="The OS accepts the permission but rejects every display and schedule, as a native call can."
          hint="press Display now or Schedule on Try: the receipt shows Failed: NATIVE_REJECTION and nothing is shown. Turn it off and press again: a rejection does not lock the notification."
          on={state.display === "fails"}
          onToggle={device.setDisplayFails}
        />
        <SwitchRow
          label="App in the background"
          description="Relay is behind another app. Chime holds interactions until the app is in front again, and a push is shown by the OS without telling the app."
          hint="push Ada's message from Try and tap its banner: the press waits in the Inbox until you turn this off."
          on={execution.visibility === "background"}
          onToggle={device.setBackground}
        />
        <SwitchRow
          label="Relay's server is offline"
          description="Relay's consumer cannot reach its server, so a reply throws and the interaction parks as failed."
          hint="use Reply on a banner: the Inbox keeps it with Retry and Discard. Turn this off, then retry."
          on={offline}
          onToggle={app.setOffline}
        />
      </Card>
      <Card
        title="The push token"
        icon={ArrowsClockwise}
        badge={{ label: "Simulated", tone: "warning" }}
        hint="The provider issues a new token while the app runs. Chime emits registrationChanged and updates the endpoint. Try this: register on Try first, then rotate and watch the token change."
      >
        <View className="items-start">
          <Button
            label="Rotate the push token"
            variant="secondary"
            size="sm"
            icon={ArrowsClockwise}
            onPress={device.rotateToken}
          />
        </View>
      </Card>
    </>
  );
};
