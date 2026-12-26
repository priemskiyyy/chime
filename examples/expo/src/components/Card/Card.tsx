import type { Icon } from "phosphor-react-native";
import type React from "react";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { Glyph } from "src/components/Glyph/Glyph";
import { Pill } from "src/components/Pill/Pill";
import type { Tone } from "src/types/Tone";

type CardProps = {
  title: string;
  icon: Icon;
  badge: { label: string; tone: Tone };
  hint: string;
  children?: ReactNode;
};

export const Card: React.FunctionComponent<CardProps> = ({
  title,
  icon: CardIcon,
  badge,
  hint,
  children,
}) => (
  <View
    role="region"
    aria-label={title}
    className="gap-3 rounded-card bg-surface p-4 shadow-card"
  >
    <View className="flex-row items-center gap-2.5">
      <View className="size-8 items-center justify-center rounded-lg bg-accent-soft">
        <Glyph icon={CardIcon} color="accent" size={18} weight="duotone" />
      </View>
      <Text role="heading" className="flex-1 text-lg font-bold text-ink">
        {title}
      </Text>
      <Pill label={badge.label} tone={badge.tone} />
    </View>
    <Text className="text-sm text-muted">{hint}</Text>
    {children}
  </View>
);
