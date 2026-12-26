import { clsx } from "clsx";
import type React from "react";
import { Text, View } from "react-native";

import type { Status } from "src/types/Status";
import { TONE_CLASSES } from "src/utils/constants/toneClasses";

type ReceiptViewProps = { name: string; receipt: Status };

export const ReceiptView: React.FunctionComponent<ReceiptViewProps> = ({
  name,
  receipt,
}) => {
  const { strong, soft, ink } = TONE_CLASSES[receipt.tone];

  return (
    <View
      role="status"
      aria-label={name}
      aria-live="polite"
      className={clsx("flex-row gap-2.5 overflow-hidden rounded-xl p-3", soft)}
    >
      <View className={clsx("w-[3px] self-stretch rounded-sm", strong)} />
      <View className="flex-1 gap-0.5">
        <Text className={clsx("text-sm font-bold", ink)}>{receipt.label}</Text>
        <Text className="text-sm text-muted">{receipt.detail}</Text>
      </View>
    </View>
  );
};
