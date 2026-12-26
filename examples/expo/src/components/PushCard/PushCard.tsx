import { useChime, usePushRegistration } from "@priemskiyyy/chime-react";
import { CloudArrowUp } from "phosphor-react-native";
import type React from "react";
import { Text, View } from "react-native";

import { Button } from "src/components/Button/Button";
import { Card } from "src/components/Card/Card";
import { describePush } from "src/formatting/describePush";
import { formatShortValue } from "src/formatting/formatShortValue";
import { useLab } from "src/hooks/useLab";
import { settle } from "src/utils/settle";

export const PushCard: React.FunctionComponent = () => {
  const chime = useChime();
  const lab = useLab();
  const push = usePushRegistration();
  const status = describePush(push);

  const handleRegisterPress = () => {
    settle(chime.push.register());
  };

  return (
    <Card
      title="Push registration"
      icon={CloudArrowUp}
      badge={{ label: status.label, tone: status.tone }}
      hint="Try this: register after you have permission. The endpoint is what your server sends to."
    >
      <Text className="text-sm text-ink">{status.detail}</Text>
      {push.endpoints.map((endpoint) => (
        <View
          key={endpoint.value}
          className="gap-0.5 rounded-xl bg-sunken p-2.5"
        >
          <Text className="text-xs font-bold text-subtle">{endpoint.kind}</Text>
          <Text className="font-mono text-sm text-ink">
            {formatShortValue(endpoint.value)}
          </Text>
        </View>
      ))}
      <View className="flex-row flex-wrap gap-2">
        <Button
          label="Register this device"
          variant="primary"
          onPress={handleRegisterPress}
        />
      </View>
      <Text className="text-sm text-muted">
        {lab.device === null
          ? "Real SDK: a push token needs a physical device, a development build and the provider's credentials (APNs on iOS, Firebase on Android). Without them registering fails, and the failure above is the real answer."
          : "Simulated device: it hands out a made-up token. The Break tab can rotate it, and the new one lands here."}
      </Text>
    </Card>
  );
};
