import { Broadcast } from "phosphor-react-native";
import type React from "react";
import { useState } from "react";
import { Text, View } from "react-native";

import { Button } from "src/components/Button/Button";
import { Card } from "src/components/Card/Card";
import { ReceiptView } from "src/components/ReceiptView/ReceiptView";
import { SwitchRow } from "src/components/SwitchRow/SwitchRow";
import { DELIVERIES } from "src/device/constants/deliveries";
import { PUSH_PRESETS } from "src/device/constants/pushPresets";
import type { PushPreset } from "src/device/types/PushPreset";
import { useLab } from "src/hooks/useLab";
import { useObservable } from "src/hooks/useObservable";
import type { Status } from "src/types/Status";
import { settle } from "src/utils/settle";

export const ServerCard: React.FunctionComponent = () => {
  const { device, policy } = useLab();
  const action = useObservable(policy);
  const [receipt, setReceipt] = useState<Status | null>(null);
  const presenting = action === "present";

  const handlePolicyToggle = (on: boolean) => {
    policy.set(on ? "present" : "suppress");
  };

  const handlePresetPress = (preset: PushPreset) => {
    if (device === null) {
      return;
    }

    settle(
      device.deliver(preset).then((delivery) => {
        setReceipt(DELIVERIES[delivery]);
      }),
    );
  };

  return (
    <Card
      title="Push from your server"
      icon={Broadcast}
      badge={
        presenting
          ? { label: "Shown while open", tone: "positive" }
          : { label: "Kept while open", tone: "warning" }
      }
      hint="Try this: send Ada's message with the policy on, then off. The foreground policy decides whether the OS shows a push while the app is open."
    >
      <SwitchRow
        label="Show pushes while the app is open"
        description="Chime's foreground policy: present, or suppress. It never applies to a notification the app displayed itself."
        on={presenting}
        onToggle={handlePolicyToggle}
      />
      {device === null ? (
        <Text className="text-sm text-muted">
          Real SDK: a remote push needs a physical device, a development build
          and your own credentials. Register above, then have your server send
          that token a push whose data.chime comes from encodeEnvelope in
          @priemskiyyy/chime/protocol.
        </Text>
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {PUSH_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              label={preset.label}
              variant="secondary"
              size="sm"
              onPress={() => handlePresetPress(preset)}
            />
          ))}
        </View>
      )}
      {receipt === null ? null : (
        <ReceiptView name="Push receipt" receipt={receipt} />
      )}
    </Card>
  );
};
