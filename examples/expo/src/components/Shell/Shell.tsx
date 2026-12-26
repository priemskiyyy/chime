import { clsx } from "clsx";
import type React from "react";
import { useState } from "react";
import { View } from "react-native";
import { match } from "ts-pattern";

import { AppHeader } from "src/components/AppHeader/AppHeader";
import { BannerHost } from "src/components/BannerHost/BannerHost";
import { BreakScreen } from "src/components/BreakScreen/BreakScreen";
import { InboxScreen } from "src/components/InboxScreen/InboxScreen";
import { TabBar } from "src/components/TabBar/TabBar";
import { TimelineScreen } from "src/components/TimelineScreen/TimelineScreen";
import { TryScreen } from "src/components/TryScreen/TryScreen";
import { useLab } from "src/hooks/useLab";
import { useRelayConsumer } from "src/hooks/useRelayConsumer";
import type { TabId } from "src/types/TabId";
import { TABS } from "src/utils/constants/tabs";

type TabPanelProps = { id: TabId; selected: boolean };

// Hidden, never unmounted: the consumer keeps working, and a screen keeps what it shows, on every tab.
const TabPanel: React.FunctionComponent<TabPanelProps> = ({ id, selected }) => (
  <View
    aria-hidden={!selected}
    className={clsx("flex-1", { hidden: !selected })}
  >
    {match(id)
      .with("try", () => <TryScreen />)
      .with("inbox", () => <InboxScreen />)
      .with("timeline", () => <TimelineScreen />)
      .with("break", () => <BreakScreen />)
      .exhaustive()}
  </View>
);

export const Shell: React.FunctionComponent = () => {
  const { device } = useLab();
  const [tab, setTab] = useState<TabId>("try");

  useRelayConsumer();

  return (
    <View className="flex-1 bg-background">
      <AppHeader />
      <View className="flex-1">
        {TABS.map(({ id }) => (
          <TabPanel key={id} id={id} selected={id === tab} />
        ))}
      </View>
      <TabBar tab={tab} onTabPress={setTab} />
      {device === null ? null : <BannerHost device={device} />}
    </View>
  );
};
