import { useNotificationInteractions } from "@priemskiyyy/chime-react";
import { clsx } from "clsx";
import type React from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Glyph } from "src/components/Glyph/Glyph";
import type { TabId } from "src/types/TabId";
import { TABS } from "src/utils/constants/tabs";

type TabItemProps = {
  tab: (typeof TABS)[number];
  selected: boolean;
  waiting: number;
  onPress: () => void;
};

const TabItem: React.FunctionComponent<TabItemProps> = ({
  tab: { label, icon },
  selected,
  waiting,
  onPress,
}) => (
  <Pressable
    role="tab"
    aria-selected={selected}
    aria-label={label}
    onPress={onPress}
    className="h-12 flex-1 items-center justify-center gap-1"
  >
    <View>
      <Glyph
        icon={icon}
        color={selected ? "accent" : "faint"}
        size={24}
        weight={selected ? "fill" : "regular"}
      />
      {waiting === 0 ? null : (
        <View
          aria-label={`${waiting} waiting`}
          className="absolute -top-1 -right-2.5 h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-surface bg-danger px-1"
        >
          <Text className="text-[10px] font-extrabold text-on-accent">
            {waiting}
          </Text>
        </View>
      )}
    </View>
    <Text
      className={clsx("text-xs font-semibold", {
        "text-accent": selected,
        "text-faint": !selected,
      })}
    >
      {label}
    </Text>
  </Pressable>
);

type TabBarProps = { tab: TabId; onTabPress: (tab: TabId) => void };

export const TabBar: React.FunctionComponent<TabBarProps> = ({
  tab,
  onTabPress,
}) => {
  const insets = useSafeAreaInsets();
  const interactions = useNotificationInteractions();

  return (
    <View
      role="tablist"
      className="flex-row border-t border-border bg-surface pt-2"
      style={{ paddingBottom: Math.max(insets.bottom, 8) }}
    >
      {TABS.map((item) => (
        <TabItem
          key={item.id}
          tab={item}
          selected={item.id === tab}
          waiting={item.id === "inbox" ? interactions.length : 0}
          onPress={() => onTabPress(item.id)}
        />
      ))}
    </View>
  );
};
