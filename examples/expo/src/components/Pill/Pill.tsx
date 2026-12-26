import { clsx } from "clsx";
import type React from "react";
import { Text, View } from "react-native";

import type { Tone } from "src/types/Tone";
import { TONE_CLASSES } from "src/utils/constants/toneClasses";

type PillProps = { label: string; tone: Tone };

export const Pill: React.FunctionComponent<PillProps> = ({ label, tone }) => {
  const { strong, soft, ink } = TONE_CLASSES[tone];

  return (
    <View
      className={clsx(
        "flex-row items-center gap-1.5 self-start rounded-full px-2 py-1",
        soft,
      )}
    >
      <View className={clsx("size-1.5 rounded-full", strong)} />
      <Text className={clsx("text-xs font-semibold", ink)}>{label}</Text>
    </View>
  );
};
