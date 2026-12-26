import type { RuntimeStatus } from "@priemskiyyy/chime";
import { useChimeStatus } from "@priemskiyyy/chime-react";
import type React from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "src/components/Pill/Pill";
import { useLab } from "src/hooks/useLab";
import type { Tone } from "src/types/Tone";

const STATE_TONES = {
  idle: "neutral",
  starting: "info",
  active: "positive",
  failed: "danger",
  disposed: "neutral",
} satisfies Record<RuntimeStatus["state"], Tone>;

export const AppHeader: React.FunctionComponent = () => {
  const insets = useSafeAreaInsets();
  const lab = useLab();
  const status = useChimeStatus();

  return (
    <View
      className="flex-row items-center gap-3 px-5 pb-3"
      style={{ paddingTop: insets.top + 8 }}
    >
      <View className="flex-1 gap-px">
        <Text role="heading" className="text-3xl font-extrabold text-ink">
          Relay
        </Text>
        <Text className="text-sm text-subtle">{lab.runtime}</Text>
      </View>
      <View className="items-end gap-1.5">
        {lab.device === null ? (
          <Pill label="Real SDK" tone="positive" />
        ) : (
          <Pill label="Simulated device" tone="warning" />
        )}
        <Pill
          label={`Chime ${status.state}`}
          tone={STATE_TONES[status.state]}
        />
      </View>
    </View>
  );
};
