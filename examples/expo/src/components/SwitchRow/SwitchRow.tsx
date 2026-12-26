import type React from "react";
import { Switch, Text, View } from "react-native";

type SwitchRowProps = {
  label: string;
  description: string;
  hint?: string;
  on: boolean;
  onToggle: (on: boolean) => void;
};

export const SwitchRow: React.FunctionComponent<SwitchRowProps> = ({
  label,
  description,
  hint,
  on,
  onToggle,
}) => (
  <View className="flex-row items-center gap-3.5 py-3">
    <View className="flex-1 gap-1">
      <Text className="text-base font-semibold text-ink">{label}</Text>
      <Text className="text-sm text-subtle">{description}</Text>
      {hint === undefined ? null : (
        <Text className="text-sm text-accent-ink">Try this: {hint}</Text>
      )}
    </View>
    <Switch
      aria-label={label}
      value={on}
      onValueChange={onToggle}
      trackColorOnClassName="accent-accent"
      trackColorOffClassName="accent-border"
      thumbColorClassName="accent-surface"
    />
  </View>
);
